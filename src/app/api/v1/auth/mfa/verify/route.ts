import { NextRequest, NextResponse } from 'next/server'
import { elevateSessionTokenToAal2 } from '@/lib/auth/app-session-store'
import {
  buildMobileAuthUser,
  getVerifiedTotpFactorId,
  mapMfaApiError,
} from '@/lib/auth/mfa-session'
import { mobileAuthErrorResponse } from '@/lib/api/mobile-auth-response'
import { enforceRateLimit } from '@/lib/security/rate-limit'
import { createMobileUserClient, getMobileUserForMfaVerify } from '@/lib/db-client/mobile'

export async function POST(req: NextRequest) {
  const rateLimited = await enforceRateLimit(req, 'auth-mfa-verify', 10, 60)
  if (rateLimited) return rateLimited

  const { user, token, error: authErr, errorCode } = await getMobileUserForMfaVerify(req)
  if (authErr || !user || !token) {
    return mobileAuthErrorResponse(authErr ?? 'Unauthorized', errorCode)
  }

  const body = await req.json().catch(() => null)
  const code = (body?.code as string | null)?.replace(/\s/g, '') ?? ''
  if (!/^\d{6}$/.test(code)) {
    return NextResponse.json({ error: 'code must be a 6-digit string' }, { status: 400 })
  }

  const supabase = createMobileUserClient(token)
  const factorId = await getVerifiedTotpFactorId(supabase)
  if (!factorId) {
    return NextResponse.json({ error: 'Two-factor authentication is not configured' }, { status: 400 })
  }

  const { data: challenge, error: challengeError } = await supabase.auth.mfa.challenge({
    factorId,
  })
  if (challengeError || !challenge) {
    return NextResponse.json(
      { error: mapMfaApiError(challengeError?.message ?? 'challenge failed') },
      { status: 400 },
    )
  }

  const { data: verified, error: verifyError } = await supabase.auth.mfa.verify({
    factorId,
    challengeId: challenge.id,
    code,
  })
  if (verifyError || !verified) {
    return NextResponse.json(
      { error: mapMfaApiError(verifyError?.message ?? 'verify failed') },
      { status: 401 },
    )
  }

  // Prefer token aal2 do adaptador; fallback eleva o Bearer da request.
  const verifiedSession = verified as {
    access_token?: string
    refresh_token?: string
    expires_at?: number | null
    expires_in?: number | null
    user?: typeof user
  }
  const accessToken =
    (typeof verifiedSession.access_token === 'string' && verifiedSession.access_token
      ? verifiedSession.access_token
      : null) ??
    (await elevateSessionTokenToAal2(token)) ??
    token
  const refreshToken =
    (typeof verifiedSession.refresh_token === 'string' && verifiedSession.refresh_token
      ? verifiedSession.refresh_token
      : null) ?? accessToken

  const expiresAt =
    typeof verifiedSession.expires_at === 'number'
      ? verifiedSession.expires_at
      : verifiedSession.expires_in != null
        ? Math.floor(Date.now() / 1000) + verifiedSession.expires_in
        : null

  return NextResponse.json({
    mfa_required: false,
    access_token: accessToken,
    refresh_token: refreshToken,
    expires_at: expiresAt,
    user: buildMobileAuthUser(verifiedSession.user ?? user),
  })
}
