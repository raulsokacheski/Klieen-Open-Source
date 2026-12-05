import { NextRequest, NextResponse } from 'next/server'
import {
  assertTotpMfaStepPending,
  completeLoginWithBackupCode,
} from '@/lib/auth/mfa-login-fallback'
import { buildMobileMfaGrantSessionPayload } from '@/lib/api/mobile-mfa-grant-response'
import { mobileAuthErrorResponse } from '@/lib/api/mobile-auth-response'
import { enforceRateLimit } from '@/lib/security/rate-limit'
import { createMobileUserClient, getMobileUserForMfaVerify } from '@/lib/db-client/mobile'

export async function POST(req: NextRequest) {
  const rateLimited = await enforceRateLimit(req, 'auth-mfa-backup', 10, 60)
  if (rateLimited) return rateLimited

  const { user, token, error: authErr, errorCode } = await getMobileUserForMfaVerify(req)
  if (authErr || !user || !token) {
    return mobileAuthErrorResponse(authErr ?? 'Unauthorized', errorCode)
  }

  const body = await req.json().catch(() => null)
  const backupCode = (body?.backup_code as string | null)?.trim() ?? ''
  if (!backupCode) {
    return NextResponse.json({ error: 'backup_code is required' }, { status: 400 })
  }

  const supabase = createMobileUserClient(token)
  const pendingError = await assertTotpMfaStepPending(supabase)
  if (pendingError) {
    return NextResponse.json({ error: 'MFA already verified for this session' }, { status: 400 })
  }

  const result = await completeLoginWithBackupCode(user.id, backupCode, { setCookie: false })
  if ('error' in result) {
    return NextResponse.json({ error: 'Invalid or used backup code' }, { status: 401 })
  }

  // Eleva Bearer aal2 + grant (mesmo contrato do TOTP / e-mail OTP).
  const payload = await buildMobileMfaGrantSessionPayload(
    token,
    body?.refresh_token ?? null,
    body?.expires_at ?? null,
    user,
    result.grantToken,
  )

  return NextResponse.json(payload)
}
