import { NextRequest, NextResponse } from 'next/server'
import { isMfaGateActive } from '@/lib/auth/mfa-fallback'
import { resolveUserMfaMethod } from '@/lib/auth/mfa-method'
import { createMobileClient, createMobileUserClient, extractMfaGrantToken } from '@/lib/db-client/mobile'

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null)
  if (!body?.refresh_token) {
    return NextResponse.json(
      { error: 'refresh_token is required' },
      { status: 400 }
    )
  }

  const supabase = createMobileClient()
  const { data, error } = await supabase.auth.refreshSession({
    refresh_token: body.refresh_token,
  })

  if (error || !data.session) {
    return NextResponse.json(
      { error: error?.message ?? 'Token refresh failed' },
      { status: 401 }
    )
  }

  const userClient = createMobileUserClient(data.session.access_token)
  const grantToken = extractMfaGrantToken(req)
  const mfaRequired = data.user
    ? await isMfaGateActive(userClient, data.user.id, grantToken)
    : false
  const mfaMethod =
    mfaRequired && data.user
      ? await resolveUserMfaMethod(data.user.id, userClient)
      : null

  return NextResponse.json({
    mfa_required: mfaRequired,
    mfa_method: mfaMethod,
    access_token: data.session.access_token,
    refresh_token: data.session.refresh_token,
    expires_at: data.session.expires_at,
  })
}
