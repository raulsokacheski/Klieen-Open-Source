import type { Session, SupabaseClient } from '@supabase/supabase-js'
import type { User } from '@supabase/supabase-js'
import { collectTotpFactors, isVerifiedTotpFactor } from '@/lib/auth/mfa-factors'

export function mapMfaApiError(message: string): string {
  const msg = message.toLowerCase()
  if (msg.includes('mfa') && (msg.includes('disabled') || msg.includes('not enabled'))) {
    return 'Two-factor authentication is not enabled on this project.'
  }
  if (msg.includes('invalid') || msg.includes('otp')) {
    return 'Invalid authenticator code.'
  }
  return 'Could not complete MFA verification.'
}

export function buildMobileAuthUser(user: User) {
  return {
    id: user.id,
    email: user.email,
    full_name: user.user_metadata?.full_name ?? null,
    is_business_account: user.user_metadata?.is_business_account === true,
  }
}

export function buildMobileSessionPayload(
  session: Session,
  user: User,
  mfaRequired: boolean,
  mfaMethod: 'totp' | 'email' | null = null,
) {
  const base = {
    mfa_required: mfaRequired,
    access_token: session.access_token,
    refresh_token: session.refresh_token,
    expires_at: session.expires_at,
  }
  if (mfaRequired) {
    return { ...base, mfa_method: mfaMethod }
  }
  return { ...base, user: buildMobileAuthUser(user) }
}

export function toSafeInternalPath(rawPath: string | null, fallback: string): string {
  if (!rawPath) return fallback
  if (!rawPath.startsWith('/')) return fallback
  if (rawPath.startsWith('//')) return fallback
  return rawPath
}

/** Senha ok, mas a sessão ainda não passou pelo TOTP (AAL1 → AAL2). */
export async function needsMfaVerificationStep(
  supabase: SupabaseClient,
): Promise<boolean> {
  const verifiedFactorId = await getVerifiedTotpFactorId(supabase)
  if (!verifiedFactorId) return false

  const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
  if (error || !data) return false
  return data.currentLevel === 'aal1' && data.nextLevel === 'aal2'
}

export async function getVerifiedTotpFactorId(
  supabase: SupabaseClient,
): Promise<string | null> {
  const { data, error } = await supabase.auth.mfa.listFactors()
  if (error) return null
  const verified = collectTotpFactors(data).find(isVerifiedTotpFactor)
  return verified?.id ?? null
}

export const AUTHENTICATED_P_HOME = '/p/dashboard/home'
export const AUTHENTICATED_CLIENT_HOME = '/home'
/** Onboarding: conta empresarial sem negócio ainda cadastrado. */
export const AUTHENTICATED_REGISTER_BUSINESS = '/home/register-business'

type AuthenticatedPathUser = {
  id: string
  user_metadata?: { is_business_account?: boolean } | null
}

/**
 * Destino final após login / visita a `/` com sessão.
 * Sem hops intermediários (`/p/dashboard` → `/p/dashboard/home`) — o Chrome
 * aborta a 1ª navegação nessa cadeia e mostra "This page couldn't load".
 */
export async function resolveDefaultAuthenticatedPath(
  supabase: SupabaseClient,
  user: AuthenticatedPathUser,
): Promise<string> {
  if (user.user_metadata?.is_business_account === true) {
    return AUTHENTICATED_P_HOME
  }
  const { data: linkedProf } = await supabase
    .from('business_professionals')
    .select('id')
    .eq('linked_user_id', user.id)
    .limit(1)
    .maybeSingle()
  return linkedProf ? AUTHENTICATED_P_HOME : AUTHENTICATED_CLIENT_HOME
}

export async function resolvePostLoginPath(
  supabase: SupabaseClient,
  user: User,
  rawNext: string | null,
): Promise<string> {
  const defaultNext = await resolveDefaultAuthenticatedPath(supabase, user)
  return toSafeInternalPath(rawNext, defaultNext)
}
