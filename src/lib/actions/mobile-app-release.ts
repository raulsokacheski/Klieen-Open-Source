'use server'

import { revalidatePath } from 'next/cache'
import { requireAdmin, logAdminAction } from '@/lib/admin-auth'
import { createAdminClient } from '@/lib/db-client/admin'
import {
  APP_RELEASES_BUCKET,
  APP_RELEASE_MAX_BYTES,
  APP_RELEASE_STORAGE_PATH,
  isValidApkFileName,
  normalizeAppReleaseVersion,
  type MobileAppReleaseCurrent,
} from '@/lib/mobile-app-release'

export async function getCurrentMobileAppRelease(): Promise<MobileAppReleaseCurrent | null> {
  const supabase = createAdminClient()
  const { data, error } = await supabase
    .from('mobile_app_release_current')
    .select('version, notes, storage_path, file_name, file_size_bytes, uploaded_by, updated_at')
    .eq('id', true)
    .maybeSingle()

  if (error || !data) return null
  return data as MobileAppReleaseCurrent
}

/**
 * Prepara URL assinada de upload do APK (somente super admin).
 * O cliente faz PUT no signedUrl e depois chama finalizeMobileAppReleaseUpload.
 */
export async function prepareMobileAppReleaseUpload(input: {
  version: string
  fileName: string
  fileSize: number
}): Promise<{ signedUrl: string; storagePath: string } | { error: string }> {
  await requireAdmin('full_access')

  const version = normalizeAppReleaseVersion(input.version)
  if (!version) {
    return { error: 'Informe uma versão válida (ex.: 1.0.3).' }
  }

  if (!Number.isFinite(input.fileSize) || input.fileSize <= 0) {
    return { error: 'Arquivo inválido.' }
  }
  if (input.fileSize > APP_RELEASE_MAX_BYTES) {
    return { error: 'O APK deve ter no máximo 50 MB.' }
  }
  if (!isValidApkFileName(input.fileName)) {
    return { error: 'Envie apenas arquivos .apk.' }
  }

  const supabase = createAdminClient()
  const { data, error } = await supabase.storage
    .from(APP_RELEASES_BUCKET)
    .createSignedUploadUrl(APP_RELEASE_STORAGE_PATH, { upsert: true })

  if (error || !data?.signedUrl) {
    console.error('[prepareMobileAppReleaseUpload]', error?.message)
    return { error: 'Não foi possível preparar o envio do APK. Tente novamente.' }
  }

  return { signedUrl: data.signedUrl, storagePath: APP_RELEASE_STORAGE_PATH }
}

/**
 * Confirma metadados após o PUT do APK no Storage.
 * Substitui o registro singleton; o objeto no Storage já foi sobrescrito (upsert).
 */
export async function finalizeMobileAppReleaseUpload(input: {
  version: string
  notes: string
  fileName: string
  fileSize: number
  storagePath: string
}): Promise<{ success: true } | { error: string }> {
  const { userId, admin } = await requireAdmin('full_access')

  const version = normalizeAppReleaseVersion(input.version)
  if (!version) {
    return { error: 'Informe uma versão válida (ex.: 1.0.3).' }
  }

  const notes = input.notes.trim().slice(0, 2000) || null
  const fileName = input.fileName.trim().split(/[/\\]/).pop() ?? ''

  if (!isValidApkFileName(fileName)) {
    return { error: 'Envie apenas arquivos .apk.' }
  }
  if (!Number.isFinite(input.fileSize) || input.fileSize <= 0 || input.fileSize > APP_RELEASE_MAX_BYTES) {
    return { error: 'Tamanho do arquivo inválido (máx. 50 MB).' }
  }
  if (input.storagePath !== APP_RELEASE_STORAGE_PATH) {
    return { error: 'Caminho de armazenamento inválido.' }
  }

  const supabase = createAdminClient()

  const { error } = await supabase.from('mobile_app_release_current').upsert(
    {
      id: true,
      version,
      notes,
      storage_path: APP_RELEASE_STORAGE_PATH,
      file_name: fileName,
      file_size_bytes: Math.floor(input.fileSize),
      uploaded_by: userId,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' },
  )

  if (error) {
    console.error('[finalizeMobileAppReleaseUpload]', error.message)
    return { error: 'Não foi possível salvar a versão. Tente novamente.' }
  }

  await logAdminAction({
    adminUserId: admin.id,
    action: 'mobile_app_release_uploaded',
    resourceType: 'mobile_app_release_current',
    resourceId: version,
    details: {
      version,
      file_name: fileName,
      file_size_bytes: Math.floor(input.fileSize),
    },
  })

  revalidatePath('/app')
  revalidatePath('/admin/app-mobile')
  return { success: true }
}

/** Remove o APK atual e limpa o registro (somente super admin). */
export async function clearMobileAppRelease(): Promise<{ success: true } | { error: string }> {
  const { admin } = await requireAdmin('full_access')
  const supabase = createAdminClient()

  const current = await getCurrentMobileAppRelease()
  if (current?.storage_path) {
    const { error: removeError } = await supabase.storage
      .from(APP_RELEASES_BUCKET)
      .remove([current.storage_path])
    if (removeError) {
      console.error('[clearMobileAppRelease] storage', removeError.message)
    }
  }

  const { error } = await supabase.from('mobile_app_release_current').delete().eq('id', true)
  if (error) {
    console.error('[clearMobileAppRelease]', error.message)
    return { error: 'Não foi possível remover a versão. Tente novamente.' }
  }

  await logAdminAction({
    adminUserId: admin.id,
    action: 'mobile_app_release_cleared',
    resourceType: 'mobile_app_release_current',
  })

  revalidatePath('/app')
  revalidatePath('/admin/app-mobile')
  return { success: true }
}
