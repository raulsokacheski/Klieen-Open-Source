import type { SupabaseClient } from '@supabase/supabase-js'
import { collectTotpFactors, isVerifiedTotpFactor } from '@/lib/auth/mfa-factors'
import { isEmailMfaEnabled } from '@/lib/auth/mfa-method'

export type TotpMfaStatus = {
  enrolled: boolean
  factorId: string | null
  friendlyName: string | null
  /** Configuração iniciada mas não confirmada com o código do app. */
  hasPendingSetup: boolean
  pendingFactorId: string | null
}

export type AccountMfaStatus = TotpMfaStatus & {
  totpEnabled: boolean
  emailEnabled: boolean
  enrolled: boolean
  /** Tela inicial no login quando ambos estão ativos. */
  primaryMethod: 'totp' | 'email' | null
  /** @deprecated Use totpEnabled / emailEnabled / primaryMethod */
  method: 'totp' | 'email' | null
}

export async function getTotpMfaStatus(supabase: SupabaseClient): Promise<TotpMfaStatus> {
  const { data, error } = await supabase.auth.mfa.listFactors()
  if (error) {
    return {
      enrolled: false,
      factorId: null,
      friendlyName: null,
      hasPendingSetup: false,
      pendingFactorId: null,
    }
  }

  const factors = collectTotpFactors(data)
  const verified = factors.find(isVerifiedTotpFactor)
  const pending = factors.find((f) => !isVerifiedTotpFactor(f))

  return {
    enrolled: !!verified,
    factorId: verified?.id ?? null,
    friendlyName: verified?.friendly_name ?? null,
    hasPendingSetup: !!pending && !verified,
    pendingFactorId: pending?.id ?? null,
  }
}

export async function getAccountMfaStatus(
  supabase: SupabaseClient,
  userId: string,
): Promise<AccountMfaStatus> {
  const totp = await getTotpMfaStatus(supabase)
  const emailEnabled = await isEmailMfaEnabled(userId)
  const totpEnabled = totp.enrolled
  const enrolled = totpEnabled || emailEnabled
  const primaryMethod = totpEnabled ? 'totp' : emailEnabled ? 'email' : null

  return {
    ...totp,
    totpEnabled,
    emailEnabled,
    enrolled,
    primaryMethod,
    method: primaryMethod,
  }
}
