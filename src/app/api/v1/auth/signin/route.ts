import { NextRequest, NextResponse } from 'next/server'
import { isMfaGateActive } from '@/lib/auth/mfa-fallback'
import { resolveUserMfaMethod } from '@/lib/auth/mfa-method'
import {
  buildMobileSessionPayload,
} from '@/lib/auth/mfa-session'
import {
  createMobileClient,
  createMobileUserClient,
  extractMfaGrantToken,
} from '@/lib/db-client/mobile'
import { enforceRateLimit } from '@/lib/security/rate-limit'
import { observeApiSecurityResponse } from '@/lib/security/observe-api'
import { withApiRouteMonitoring } from '@/lib/monitoring/with-api-route'

async function postSignIn(req: NextRequest) {
  const rateLimited = await enforceRateLimit(req, 'auth-signin', 10, 60)
  if (rateLimited) return rateLimited

  const body = await req.json().catch(() => null)
  if (!body?.email || !body?.password) {
    return NextResponse.json(
      { error: 'email and password are required' },
      { status: 400 },
    )
  }

  const supabase = createMobileClient()
  const { data, error } = await supabase.auth.signInWithPassword({
    email: body.email,
    password: body.password,
  })

  if (error || !data.session || !data.user) {
    const msg = error?.message ?? ''
    if (msg.includes('Invalid login credentials')) {
      await observeApiSecurityResponse(req, 401, { context: { route: 'auth-signin' } })
      return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 })
    }
    if (msg.includes('Email not confirmed')) {
      await observeApiSecurityResponse(req, 401, { context: { route: 'auth-signin' } })
      return NextResponse.json({ error: 'Email not confirmed' }, { status: 401 })
    }
    await observeApiSecurityResponse(req, 401, { context: { route: 'auth-signin' } })
    return NextResponse.json(
      { error: 'Authentication failed' },
      { status: 401 },
    )
  }

  const userClient = createMobileUserClient(data.session.access_token)
  const grantToken = extractMfaGrantToken(req)
  const mfaRequired = await isMfaGateActive(userClient, data.user.id, grantToken)
  const mfaMethod = mfaRequired
    ? await resolveUserMfaMethod(data.user.id, userClient)
    : null

  return NextResponse.json(
    buildMobileSessionPayload(data.session, data.user, mfaRequired, mfaMethod),
  )
}

export const POST = withApiRouteMonitoring('v1/auth/signin', postSignIn)
