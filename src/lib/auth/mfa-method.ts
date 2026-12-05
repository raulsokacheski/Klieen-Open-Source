import type { SupabaseClient } from '@supabase/supabase-js'
import { createAdminClient } from '@/lib/db-client/admin'
import { getVerifiedTotpFactorId } from '@/lib/auth/mfa-session'

export type MfaMethod = 'totp' | 'email'

type MfaSettingsRow = {
  mfa_method: MfaMethod | null
  email_mfa_enabled: boolean | null
}

async function getMfaSettingsRow(userId: string): Promise<MfaSettingsRow | null> {
  const admin = createAdminClient()
  const { data } = await admin
    .from('user_mfa_settings')
    .select('mfa_method, email_mfa_enabled')
    .eq('user_id', userId)
    .maybeSingle()

  return data ?? null
}

/** Método persistido no banco (preferência de login / legado). */
export async function getStoredMfaMethod(userId: string): Promise<MfaMethod | null> {
  const data = await getMfaSettingsRow(userId)
  if (data?.mfa_method === 'totp' || data?.mfa_method === 'email') {
    return data.mfa_method
  }
  return null
}

export async function isEmailMfaEnabled(userId: string): Promise<boolean> {
  const data = await getMfaSettingsRow(userId)
  if (!data) return false
  if (data.email_mfa_enabled === true) return true
  if (data.email_mfa_enabled === false) return false
  return data.mfa_method === 'email'
}

/** @deprecated Preferir isEmailMfaEnabled */
export async function isEmailMfaMethod(userId: string): Promise<boolean> {
  return isEmailMfaEnabled(userId)
}

/** Método principal no login (app tem prioridade quando ambos estão ativos). */
export async function resolveUserMfaMethod(
  userId: string,
  supabase?: SupabaseClient,
): Promise<MfaMethod | null> {
  if (supabase) {
    const factorId = await getVerifiedTotpFactorId(supabase)
    if (factorId) return 'totp'
  }

  if (await isEmailMfaEnabled(userId)) return 'email'

  const stored = await getStoredMfaMethod(userId)
  if (stored === 'totp' || stored === 'email') return stored

  return null
}

export async function setUserMfaMethod(userId: string, method: MfaMethod): Promise<void> {
  const admin = createAdminClient()
  const { error } = await admin.from('user_mfa_settings').upsert(
    {
      user_id: userId,
      mfa_method: method,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' },
  )
  if (error) throw error
}

export async function setEmailMfaEnabled(userId: string, enabled: boolean): Promise<void> {
  const admin = createAdminClient()
  const { error } = await admin.from('user_mfa_settings').upsert(
    {
      user_id: userId,
      email_mfa_enabled: enabled,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id' },
  )
  if (error) throw error
}

export async function clearUserMfaMethod(userId: string): Promise<void> {
  const admin = createAdminClient()
  await admin.from('user_mfa_settings').delete().eq('user_id', userId)
}

export async function isTotpMfaMethod(
  userId: string,
  supabase?: SupabaseClient,
): Promise<boolean> {
  if (supabase) {
    const factorId = await getVerifiedTotpFactorId(supabase)
    if (factorId) return true
  }
  return (await getStoredMfaMethod(userId)) === 'totp'
}
