import type { User } from '@supabase/supabase-js'
import { elevateSessionTokenToAal2 } from '@/lib/auth/app-session-store'
import { buildMobileAuthUser } from '@/lib/auth/mfa-session'
import { verifySessionToken } from '@/lib/auth/session-token'
import { createMobileClient } from '@/lib/db-client/mobile'

/**
 * Resposta padrão após MFA backup/e-mail no mobile:
 * eleva Bearer para aal2 (mesmo padrão do TOTP mfa.verify) + devolve grant.
 */
export async function buildMobileMfaGrantSessionPayload(
  accessToken: string,
  refreshToken: string | null,
  expiresAt: number | null | undefined,
  user: User,
  mfaGrantToken: string,
) {
  const elevated = (await elevateSessionTokenToAal2(accessToken)) ?? accessToken
  const nextRefresh =
    !refreshToken || refreshToken === accessToken ? elevated : refreshToken

  let resolvedExpiresAt = expiresAt ?? null
  if (elevated !== accessToken) {
    const payload = await verifySessionToken(elevated)
    if (payload?.exp != null) resolvedExpiresAt = payload.exp
  }

  let resolvedUser = user
  const supabase = createMobileClient()
  const { data } = await supabase.auth.getUser(elevated)
  if (data.user) resolvedUser = data.user

  return {
    mfa_required: false,
    mfa_grant_token: mfaGrantToken,
    access_token: elevated,
    refresh_token: nextRefresh,
    expires_at: resolvedExpiresAt,
    user: buildMobileAuthUser(resolvedUser),
  }
}

export function sessionFieldsFromBearerContext(
  token: string,
  user: User,
): {
  access_token: string
  refresh_token: string | null
  expires_at: number | null
  user: User
} {
  return {
    access_token: token,
    refresh_token: null,
    expires_at: null,
    user,
  }
}
