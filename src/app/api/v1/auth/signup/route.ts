import { NextRequest, NextResponse } from 'next/server'
import { createMobileClient } from '@/lib/db-client/mobile'
import { enforceRateLimit } from '@/lib/security/rate-limit'
import {
  validateBetaCodeRequiredForSignup,
  redeemBetaAfterSignup,
  rollbackSignupUser,
  ensureUserProfileAfterSignup,
} from '@/lib/beta/signup-flow'
import { resolvePublicSiteOrigin } from '@/lib/site-url'

export async function POST(req: NextRequest) {
  const rateLimited = await enforceRateLimit(req, 'auth-signup', 5, 60)
  if (rateLimited) return rateLimited

  const body = await req.json().catch(() => null)
  if (!body?.email || !body?.password) {
    return NextResponse.json(
      { error: 'email and password are required' },
      { status: 400 }
    )
  }

  const pwd: string = body.password
  if (
    pwd.length < 8 ||
    !/[a-z]/.test(pwd) ||
    !/[A-Z]/.test(pwd) ||
    !/[0-9]/.test(pwd) ||
    !/[^a-zA-Z0-9]/.test(pwd)
  ) {
    return NextResponse.json(
      {
        error:
          'Password must be at least 8 characters and contain a lowercase letter, an uppercase letter, a digit, and a symbol.',
      },
      { status: 400 }
    )
  }

  const betaValidation = await validateBetaCodeRequiredForSignup(body.beta_code)
  if (!betaValidation.ok) {
    return NextResponse.json({ error: betaValidation.error }, { status: 400 })
  }

  const supabase = createMobileClient()
  const { data, error } = await supabase.auth.signUp({
    email: body.email,
    password: body.password,
    options: {
      data: {
        full_name: body.full_name ?? '',
        is_business_account: false,
      },
      emailRedirectTo: `${resolvePublicSiteOrigin().replace(/\/$/, '')}/auth/callback`,
    },
  })

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 400 })
  }

  if (data.user?.id && body.beta_code) {
    const redeemResult = await redeemBetaAfterSignup(String(body.beta_code), data.user.id)
    if (!redeemResult.ok) {
      await rollbackSignupUser(data.user.id)
      return NextResponse.json({ error: redeemResult.error }, { status: 400 })
    }
  }

  if (data.user?.id) {
    const fullName =
      typeof data.user.user_metadata?.full_name === 'string'
        ? data.user.user_metadata.full_name
        : typeof body.full_name === 'string'
          ? body.full_name
          : ''

    await ensureUserProfileAfterSignup({
      userId: data.user.id,
      fullName,
      isBusinessAccount: false,
      createdAt: data.user.created_at ?? undefined,
    })
  }

  // If email confirmation is required, session will be null
  if (!data.session) {
    return NextResponse.json({
      message: 'Confirmation email sent. Please verify your email before signing in.',
      user: { id: data.user?.id, email: data.user?.email },
    })
  }

  return NextResponse.json({
    access_token: data.session.access_token,
    refresh_token: data.session.refresh_token,
    expires_at: data.session.expires_at,
    user: {
      id: data.user!.id,
      email: data.user!.email,
      full_name: data.user!.user_metadata?.full_name ?? body.full_name ?? null,
      is_business_account: false,
    },
  })
}
