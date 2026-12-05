import { NextRequest, NextResponse } from 'next/server'
import { assertMfaStepPending, sendLoginEmailOtpForUser } from '@/lib/auth/mfa-login-fallback'
import { mobileAuthErrorResponse } from '@/lib/api/mobile-auth-response'
import { enforceRateLimit } from '@/lib/security/rate-limit'
import { createMobileUserClient, getMobileUserForMfaVerify } from '@/lib/db-client/mobile'

export async function POST(req: NextRequest) {
  const rateLimited = await enforceRateLimit(req, 'auth-mfa-email-send', 5, 60)
  if (rateLimited) return rateLimited

  const { user, token, error: authErr, errorCode } = await getMobileUserForMfaVerify(req)
  if (authErr || !user || !token) {
    return mobileAuthErrorResponse(authErr ?? 'Unauthorized', errorCode)
  }

  if (!user.email) {
    return NextResponse.json({ error: 'Account has no email' }, { status: 400 })
  }

  const supabase = createMobileUserClient(token)
  const pendingError = await assertMfaStepPending(supabase, user.id)
  if (pendingError) {
    return NextResponse.json({ error: 'MFA already verified for this session' }, { status: 400 })
  }

  const result = await sendLoginEmailOtpForUser(user.id, user.email)
  if ('error' in result) {
    const status = result.error.includes('desativado') || result.error.includes('não está disponível')
      ? 403
      : result.error.includes('não está configurado')
        ? 503
        : 429
    return NextResponse.json(
      {
        error:
          status === 403
            ? 'Email fallback is disabled for this account'
            : status === 503
              ? 'Email delivery is not configured'
              : 'Too many email requests. Try again later.',
      },
      { status },
    )
  }

  return NextResponse.json({ success: true })
}
