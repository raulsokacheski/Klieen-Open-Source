'use server'

import { createClient } from '@/lib/db-client/server'
import { createAdminClient } from '@/lib/db-client/admin'
import {
  BUSINESS_ASSETS_BUCKET,
  storagePathFromPublicUrl,
} from '@/lib/storage/media-cleanup'

type SignedUploadResult = { signedUrl: string; publicUrl: string } | { error: string }

const ALLOWED_BUCKETS = ['business-assets', 'support-attachments', 'patient-records'] as const

/** Mensagem segura em PT-BR; detalhes no servidor. */
function mapStorageSignedUrlError(
  error: { message?: string; statusCode?: string },
  operation: string,
): string {
  const raw = `${error.message ?? ''} ${error.statusCode ?? ''}`.toLowerCase()
  if (
    raw.includes('bucket') ||
    raw.includes('not found') ||
    raw.includes('does not exist') ||
    raw.includes('não existe') ||
    raw.includes('recurso') ||
    raw.includes('resource')
  ) {
    return 'Armazenamento indisponível ou bucket não configurado. No Supabase: Storage → crie os buckets business-assets, support-attachments e patient-records (ou aplique a migration 011_storage_buckets).'
  }
  console.error(`[${operation}]`, error.message, error.statusCode)
  return 'Não foi possível preparar o envio do arquivo. Tente novamente.'
}
type AllowedBucket = (typeof ALLOWED_BUCKETS)[number]

async function getOwnedBusinessIds(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
): Promise<string[]> {
  const { data } = await supabase.from('businesses').select('id').eq('user_id', userId)
  return (data ?? []).map((b: { id: string }) => b.id)
}

/**
 * patient-records: autoriza o negócio ativo do painel /p (dono ou profissional vinculado).
 * Secretariado não envia/apaga arquivos clínicos — alinhado a resolvePatientCallerCtx.
 */
async function isPatientRecordsPathAuthorized(path: string): Promise<boolean> {
  const { isSafeProntuarioStoragePath } = await import('@/lib/prontuario/file-upload')
  const { resolveOperationalCallerCtx } = await import('@/lib/dashboard/caller-scope')
  const ctx = await resolveOperationalCallerCtx()
  if (!ctx || ctx.isSecretariado) return false

  return isSafeProntuarioStoragePath(path, ctx.businessId)
}

async function isPathAuthorized(
  bucket: AllowedBucket,
  path: string,
  userId: string,
  supabase: Awaited<ReturnType<typeof createClient>>,
): Promise<boolean> {
  if (bucket === 'support-attachments') {
    // Path must be scoped to the caller's own user ID
    return path.startsWith(`${userId}/`)
  }

  if (bucket === 'business-assets') {
    // Profile images are stored as <userId>/avatar-... or <userId>/banner-...
    if (path.startsWith(`${userId}/`)) return true
    // Service and professional images are stored as services/<bizId>/... or professionals/<bizId>/...
    const bizIds = await getOwnedBusinessIds(supabase, userId)
    return bizIds.some(
      (id) => path.startsWith(`services/${id}/`) || path.startsWith(`professionals/${id}/`),
    )
  }

  if (bucket === 'patient-records') {
    return isPatientRecordsPathAuthorized(path)
  }

  return false
}

/**
 * Issues a signed upload URL for a Supabase Storage path.
 * Validates that the bucket is in the allowlist and the path is scoped
 * to a resource the caller may access (owned business or active linked scope).
 */
export async function getSignedUploadUrl(
  bucket: string,
  path: string,
  options?: { upsert?: boolean },
): Promise<SignedUploadResult> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Sessão expirada. Faça login novamente.' }

  if (!ALLOWED_BUCKETS.includes(bucket as AllowedBucket)) {
    return { error: 'Bucket inválido.' }
  }

  const authorized = await isPathAuthorized(bucket as AllowedBucket, path, user.id, supabase)
  if (!authorized) {
    return {
      error:
        'Sem permissão para este caminho no armazenamento. Verifique o negócio ativo ou recarregue a página.',
    }
  }

  const admin = createAdminClient()
  const { data, error } = await admin.storage
    .from(bucket)
    .createSignedUploadUrl(path, { upsert: options?.upsert ?? false })

  if (error || !data) {
    return { error: mapStorageSignedUrlError(error ?? {}, 'getSignedUploadUrl') }
  }

  const {
    data: { publicUrl },
  } = admin.storage.from(bucket).getPublicUrl(path)
  return { signedUrl: data.signedUrl, publicUrl }
}

/**
 * Deletes a storage object from a bucket. Used for best-effort cleanup on upload errors.
 * Applies the same bucket + path authorization as getSignedUploadUrl.
 */
export async function deleteStorageObject(
  bucket: string,
  path: string,
): Promise<{ error?: string }> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Sessão expirada.' }

  if (!ALLOWED_BUCKETS.includes(bucket as AllowedBucket)) {
    return { error: 'Bucket inválido.' }
  }

  const authorized = await isPathAuthorized(bucket as AllowedBucket, path, user.id, supabase)
  if (!authorized) return { error: 'Sem permissão para este caminho no armazenamento.' }

  const admin = createAdminClient()
  const { error } = await admin.storage.from(bucket).remove([path])
  return error ? { error: mapStorageSignedUrlError(error, 'deleteStorageObject') } : {}
}

/**
 * Descarta URL pública de business-assets ainda não commitada no banco (upload abandonado).
 * Ignora URLs externas. Mesma autorização de path que getSignedUploadUrl.
 */
export async function discardBusinessAssetUrl(
  url: string | null | undefined,
): Promise<{ error?: string }> {
  const trimmed = typeof url === 'string' ? url.trim() : ''
  if (!trimmed) return {}

  const path = storagePathFromPublicUrl(BUSINESS_ASSETS_BUCKET, trimmed)
  if (!path) return {}

  return deleteStorageObject(BUSINESS_ASSETS_BUCKET, path)
}
