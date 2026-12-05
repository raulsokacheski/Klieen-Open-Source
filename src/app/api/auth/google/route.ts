import { NextRequest, NextResponse } from 'next/server'
import { publicUrlForPath, resolveRequestPublicOrigin } from '@/lib/request-public-origin'
import {
  createRouteHandlerCookieJar,
  createSupabaseRouteHandlerClient,
} from '@/lib/db-client/route-handler'
import { toSafeInternalPath } from '@/lib/auth/mfa-session'
import { isBetaSignupGateEnabled } from '@/lib/beta/gate'
import { lookupBetaCodeForSignup } from '@/lib/beta/redeem'
import {
  BETA_PENDING_COOKIE,
  buildBetaPendingCookieValue,
} from '@/lib/beta/pending-cookie'

const BETA_PENDING_TTL_SEC = 10 * 60

/**
 * POST nativo garante cookie PKCE (code_verifier) no Set-Cookie da resposta.
 *
 * - Browser web: form POST → redirect 302 para Google (fluxo clássico).
 * - App Capacitor: Accept: application/json + X-Klieen-Client: capacitor
 *   → JSON `{ url }` com redirectTo `klieen://` (prod) ou `klieen-dev://` (dev).
 *   Google bloqueia OAuth no WebView (403 disallowed_useragent).
 */
export async function POST(request: NextRequest) {
  const formData = await request.formData()
  const next = toSafeInternalPath(formData.get('next') as string | null, '/home')
  const origin = resolveRequestPublicOrigin(request)
  const cookieJar = createRouteHandlerCookieJar()
  const supabase = createSupabaseRouteHandlerClient(request, cookieJar.collect)

  const wantsJson =
    request.headers.get('accept')?.includes('application/json') === true ||
    request.headers.get('x-klieen-client') === 'capacitor' ||
    formData.get('client') === 'capacitor'

  if (await isBetaSignupGateEnabled()) {
    const betaCode = (formData.get('beta_code') as string | null)?.trim() ?? ''
    if (betaCode) {
      const lookup = await lookupBetaCodeForSignup(betaCode)
      if (!lookup.ok) {
        if (wantsJson) {
          return cookieJar.applyTo(
            NextResponse.json(
              { error: 'Informe um código beta válido para criar conta com Google.' },
              { status: 400 },
            ),
          )
        }
        const url = publicUrlForPath(request, '/register')
        url.searchParams.set(
          'message',
          'Informe um código beta válido para criar conta com Google.',
        )
        // 303: após POST do form, forçar GET (307 preservaria POST).
        return cookieJar.applyTo(NextResponse.redirect(url, 303))
      }
      cookieJar.collect([
        {
          name: BETA_PENDING_COOKIE,
          value: buildBetaPendingCookieValue(lookup.id),
          options: {
            httpOnly: true,
            sameSite: 'lax',
            secure: process.env.NODE_ENV === 'production',
            maxAge: BETA_PENDING_TTL_SEC,
            path: '/',
          },
        },
      ])
    }
  }

  // App nativo: deep link por ambiente (evita Android perguntar qual app abrir).
  // Dev → klieen-dev:// | Prod → klieen://
  const devHost = process.env.NEXT_PUBLIC_DEV_HOST?.trim() || 'dev.agenda.exemplo.com'
  const nativeScheme = origin.includes(devHost) ? 'klieen-dev' : 'klieen'
  const callbackUrl = wantsJson
    ? `${nativeScheme}://auth/callback?next=${encodeURIComponent(next)}`
    : `${origin}/auth/callback?next=${encodeURIComponent(next)}`

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: callbackUrl },
  })

  if (error || !data.url) {
    if (wantsJson) {
      return cookieJar.applyTo(
        NextResponse.json({ error: 'Erro ao autenticar com Google.' }, { status: 500 }),
      )
    }
    const url = publicUrlForPath(request, '/login')
    url.searchParams.set('message', 'Erro ao autenticar com Google.')
    return cookieJar.applyTo(NextResponse.redirect(url, 303))
  }

  if (wantsJson) {
    return cookieJar.applyTo(NextResponse.json({ url: data.url }))
  }

  // 303 See Other: browser faz GET em /authorize (Supabase rejeita POST com 405).
  // NextResponse.redirect sem status usa 307 e preserva o método do form POST.
  return cookieJar.applyTo(NextResponse.redirect(data.url, 303))
}
