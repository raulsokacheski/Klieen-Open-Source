import 'server-only'

import { createAdminClient } from '@/lib/db-client/admin'

const MAX_ANALYSES_PER_HOUR = 10
const ACTION = 'openai_log_analysis'

export async function assertOpenAiAnalysisRateLimit(adminUserId: string): Promise<string | null> {
  const supabase = createAdminClient()
  const since = new Date(Date.now() - 60 * 60 * 1000).toISOString()

  const { count, error } = await supabase
    .from('admin_audit_logs')
    .select('id', { count: 'exact', head: true })
    .eq('admin_user_id', adminUserId)
    .eq('action', ACTION)
    .gte('created_at', since)

  if (error) {
    console.error('[assertOpenAiAnalysisRateLimit]', error.message)
    return null
  }

  if ((count ?? 0) >= MAX_ANALYSES_PER_HOUR) {
    return `Limite de ${MAX_ANALYSES_PER_HOUR} análises por hora atingido. Tente novamente mais tarde.`
  }

  return null
}

export { ACTION as OPENAI_LOG_ANALYSIS_ACTION }
