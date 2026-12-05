import { createClient } from '@/lib/db-client/server'
import { createAdminClient } from '@/lib/db-client/admin'
import { isSafeProntuarioStoragePath } from '@/lib/prontuario/file-upload'

export async function resolveSignedProntuarioFileUrl(
  filePath: string,
): Promise<{ url?: string; error?: string; status?: number }> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return { error: 'Sessão expirada. Faça login novamente.', status: 401 }
  }

  const { resolveOperationalCallerCtx } = await import('@/lib/dashboard/caller-scope')
  const ctx = await resolveOperationalCallerCtx()
  if (!ctx) return { error: 'Negócio não encontrado.', status: 403 }

  const trimmedPath = filePath.trim()
  if (!isSafeProntuarioStoragePath(trimmedPath, ctx.businessId)) {
    return { error: 'Acesso negado.', status: 403 }
  }

  const { data: fileRow } = await supabase
    .from('prontuario_file_entries')
    .select('id, prontuario_id')
    .eq('file_path', trimmedPath)
    .maybeSingle()

  if (!fileRow) return { error: 'Arquivo não encontrado.', status: 404 }

  const { data: prontuarioRow } = await supabase
    .from('patient_prontuarios')
    .select('id')
    .eq('id', fileRow.prontuario_id)
    .eq('business_id', ctx.businessId)
    .maybeSingle()

  if (!prontuarioRow) return { error: 'Acesso negado.', status: 403 }

  const admin = createAdminClient()
  const { data, error } = await admin.storage
    .from('patient-records')
    .createSignedUrl(trimmedPath, 60 * 60)

  if (error || !data?.signedUrl) {
    return { error: 'Não foi possível gerar o link.', status: 502 }
  }

  return { url: data.signedUrl }
}
