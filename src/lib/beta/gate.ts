import 'server-only'

import { cache } from 'react'
import { createAdminClient } from '@/lib/db-client/admin'

export const BETA_SIGNUP_GATE_KEY = 'beta_signup_gate_enabled'

/**
 * Gate de cadastro beta. Fail-safe: desligado.
 * `BETA_SIGNUP_GATE_ENABLED` no env sobrescreve platform_settings quando definido.
 */
export const isBetaSignupGateEnabled = cache(async (): Promise<boolean> => {
  const envOverride = process.env.BETA_SIGNUP_GATE_ENABLED?.trim().toLowerCase()
  if (envOverride === 'true') return true
  if (envOverride === 'false') return false

  try {
    const supabase = createAdminClient()
    const { data } = await supabase
      .from('platform_settings')
      .select('value')
      .eq('key', BETA_SIGNUP_GATE_KEY)
      .maybeSingle()
    return data?.value === true
  } catch {
    return false
  }
})
