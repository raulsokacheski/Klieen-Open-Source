import 'server-only'

import { createAdminClient } from '@/lib/db-client/admin'
import { isBetaSignupGateEnabled } from '@/lib/beta/gate'
import {
  redeemBetaCodeByIdForUser,
  redeemBetaCodeForUser,
  lookupBetaCodeForSignup,
  BETA_CODE_USER_ERROR,
} from '@/lib/beta/redeem'
import {
  readBetaPendingCookieCodeId,
  clearBetaPendingCookie,
} from '@/lib/beta/pending-cookie'

export { BETA_CODE_USER_ERROR }

export async function validateBetaCodeRequiredForSignup(
  rawCode: string | null | undefined,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const gateOn = await isBetaSignupGateEnabled()
  if (!gateOn) return { ok: true }

  const code = (rawCode ?? '').trim()
  if (!code) {
    return { ok: false, error: 'Informe o código beta para criar sua conta.' }
  }

  const lookup = await lookupBetaCodeForSignup(code)
  if (!lookup.ok) return { ok: false, error: BETA_CODE_USER_ERROR }
  return { ok: true }
}

export async function redeemBetaAfterSignup(
  rawCode: string,
  userId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const gateOn = await isBetaSignupGateEnabled()
  if (!gateOn) return { ok: true }

  const redeemed = await redeemBetaCodeForUser(rawCode, userId)
  if (!redeemed) return { ok: false, error: BETA_CODE_USER_ERROR }
  return { ok: true }
}

export async function rollbackSignupUser(userId: string): Promise<void> {
  const admin = createAdminClient()
  await admin.auth.admin.deleteUser(userId)
}

export type EnsureUserProfileAfterSignupInput = {
  userId: string
  fullName?: string | null
  phone?: string | null
  isBusinessAccount?: boolean
  createdAt?: string
  referredByUserId?: string | null
}

/** Garante linha em user_profiles após cadastro (web, OAuth, mobile). Idempotente via upsert. */
export async function ensureUserProfileAfterSignup(
  input: EnsureUserProfileAfterSignupInput,
): Promise<void> {
  const admin = createAdminClient()
  const fullName = (input.fullName ?? '').trim()

  await admin.from('user_profiles').upsert(
    {
      user_id: input.userId,
      full_name: fullName,
      ...(input.phone ? { phone: input.phone } : {}),
      is_business_account: input.isBusinessAccount ?? false,
      created_at: input.createdAt ?? new Date().toISOString(),
      ...(input.referredByUserId ? { referred_by_user_id: input.referredByUserId } : {}),
    },
    { onConflict: 'user_id' },
  )
}

/**
 * OAuth callback: garante user_profiles e, com beta gate ativo, exige código reservado no cookie.
 * Retorna URL de redirect se bloqueado, ou null se pode continuar.
 */
export async function enforceBetaGateAfterOAuth(
  userId: string,
  userMetadata: Record<string, unknown> | undefined,
  authCreatedAt?: string,
): Promise<string | null> {
  const admin = createAdminClient()
  const { data: profile } = await admin
    .from('user_profiles')
    .select('user_id')
    .eq('user_id', userId)
    .maybeSingle()

  if (profile) return null

  const gateOn = await isBetaSignupGateEnabled()
  if (gateOn) {
    const codeId = await readBetaPendingCookieCodeId()
    await clearBetaPendingCookie()

    if (!codeId) {
      return `/register?message=${encodeURIComponent('Cadastro em fase beta. Crie sua conta em /register com um código válido.')}`
    }

    const redeemed = await redeemBetaCodeByIdForUser(codeId, userId)
    if (!redeemed) {
      return `/register?message=${encodeURIComponent(BETA_CODE_USER_ERROR)}`
    }
  }

  await ensureUserProfileAfterSignup({
    userId,
    fullName:
      typeof userMetadata?.full_name === 'string' ? userMetadata.full_name : '',
    isBusinessAccount: userMetadata?.is_business_account === true,
    createdAt: authCreatedAt,
  })

  return null
}
