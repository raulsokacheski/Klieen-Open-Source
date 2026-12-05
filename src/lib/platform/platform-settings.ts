import 'server-only'
import { cache } from 'react'
import { createAdminClient } from '@/lib/db-client/admin'

/** Chave da flag global que libera (ou trava) a página pública simplificada. */
export const SIMPLIFIED_PAGE_KEY = 'simplified_public_page_enabled'

/** Chave da trava de cadastro beta (código obrigatório no signup). */
export const BETA_SIGNUP_GATE_KEY = 'beta_signup_gate_enabled'

/**
 * Flag global controlada pelo admin: indica se a página pública simplificada
 * (AgendaTemplate) está liberada para o público.
 *
 * Quando `false` (padrão), o visitante é enviado direto ao agendamento e a
 * edição da página no dashboard fica oculta. Leitura via service-role
 * (server-only); em qualquer falha retorna `false` (trava ligada — fail-safe).
 *
 * `cache` deduplica a leitura dentro de um mesmo request.
 */
export { isBetaSignupGateEnabled } from '@/lib/beta/gate'

export const isSimplifiedPublicPageEnabled = cache(async (): Promise<boolean> => {
  try {
    const supabase = createAdminClient()
    const { data } = await supabase
      .from('platform_settings')
      .select('value')
      .eq('key', SIMPLIFIED_PAGE_KEY)
      .maybeSingle()
    return data?.value === true
  } catch {
    return false
  }
})
