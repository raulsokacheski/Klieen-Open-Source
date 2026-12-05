import { NextRequest, NextResponse } from 'next/server'
import {
  assertMfaStepPending,
  completeLoginWithEmailOtp,
} from '@/lib/auth/mfa-login-fallback'
import { buildMobileMfaGrantSessionPayload } from '@/lib/api/mobile-mfa-grant-response'
import { mobileAuthErrorResponse } from '@/lib/api/mobile-auth-response'
import { enforceRateLimit } from '@/lib/security/rate-limit'
import { createMobileUserClient, getMobileUserForMfaVerify } from '@/lib/db-client/mobile'

export async function POST(req: NextRequest) {
  const rateLimited = await enforceRateLimit(req, 'auth-mfa-email-verify', 10, 60)
  if (rateLimited) return rateLimited

  const { user, token, error: authErr, errorCode } = await getMobileUserForMfaVerify(req)
  if (authErr || !user || !token) {
    return mobileAuthErrorResponse(authErr ?? 'Unauthorized', errorCode)
  }

  if (!user.email) {
    return NextResponse.json({ error: 'Account has no email' }, { status: 400 })
  }

  const body = await req.json().catch(() => null)
  const code = (body?.code as string | null)?.replace(/\s/g, '') ?? ''
  if (!/^\d{6,8}$/.test(code)) {
    return NextResponse.json({ error: 'code must be a 6–8 digit string' }, { status: 400 })
  }

  const supabase = createMobileUserClient(token)
  const pendingError = await assertMfaStepPending(supabase, user.id)
  if (pendingError) {
    return NextResponse.json({ error: 'MFA already verified for this session' }, { status: 400 })
  }

  const result = await completeLoginWithEmailOtp(
    supabase,
    user.id,
    user.email,
    code,
    { setCookie: false },
  )

  if ('error' in result) {
    return NextResponse.json({ error: 'Invalid or expired email code' }, { status: 401 })
  }

  // Eleva Bearer aal2 + grant (mesmo contrato do TOTP mfa.verify / web elevateAppSessionToAal2).
  const payload = await buildMobileMfaGrantSessionPayload(
    result.accessToken || token,
    result.refreshToken || body?.refresh_token || null,
    result.expiresAt ?? body?.expires_at ?? null,
    user,
    result.grantToken,
  )

  return NextResponse.json(payload)
}
