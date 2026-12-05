import { NextResponse, type NextRequest } from 'next/server'

import { hasVerifiedTotpFactor } from '@/lib/auth/local-totp'
import { isPostgresAuthEnabled } from '@/lib/auth/postgres-auth'
import { postgresPanelRedirect } from '@/lib/auth/postgres-panel-redirect'
import {
  APP_SESSION_COOKIE,
  sessionPayloadAal,
  verifySessionToken,
  type SessionTokenPayload,
} from '@/lib/auth/session-token'
import { query } from '@/lib/db/client'
import { CORRELATION_HEADER } from '@/lib/monitoring/types'

const PROTECTED_PREFIXES = ['/home', '/p/', '/b/', '/settings', '/admin', '/sessao', '/painel']

const AUTH_LANDING_PATHS = new Set(['/', '/login', '/register', '/forgot-password'])

function nextWithPathname(request: NextRequest, correlationId: string): NextResponse {
  const requestHeaders = new Headers(request.headers)
  requestHeaders.set('x-pathname', request.nextUrl.pathname)
  requestHeaders.set(CORRELATION_HEADER, correlationId)
  const response = NextResponse.next({ request: { headers: requestHeaders } })
  response.headers.set(CORRELATION_HEADER, correlationId)
  return response
}

function redirectTo(request: NextRequest, pathname: string): NextResponse {
  const url = request.nextUrl.clone()
  url.pathname = pathname
  url.search = ''
  return NextResponse.redirect(url)
}

function clearLocalSession(response: NextResponse): NextResponse {
  response.cookies.set(APP_SESSION_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  })
  return response
}

/** Cookie assinado sem linha em app_sessions (banco recriado) não pode prender o login. */
async function sessionRowExists(payload: SessionTokenPayload): Promise<boolean> {
  const rows = await query<{ ok: number }>(
    `SELECT 1 AS ok
       FROM public.app_sessions
      WHERE id = $1
        AND user_id = $2
        AND expires_at > now()`,
    [payload.sid, payload.sub],
  )
  return rows.length > 0
}

/**
 * Sessão parcial (senha ok, TOTP ainda não): aal1 + factor verified.
 * Dispositivos confiados / backup elevam aal2 no login — proxy só olha o claim.
 */
export async function sessionNeedsMfaStep(payload: SessionTokenPayload): Promise<boolean> {
  if (sessionPayloadAal(payload) === 'aal2') return false
  try {
    return await hasVerifiedTotpFactor(payload.sub)
  } catch (error) {
    console.error('mfa gate:', error instanceof Error ? error.message : 'falha')
    return true
  }
}

/**
 * Sessão do Postgres local.
 * Devolve null só quando o auth Postgres não está configurado (sandbox exige Postgres).
 * Não há fallback para Supabase Cloud neste repo.
 */
export async function continueWithPostgresSession(
  request: NextRequest,
  correlationId: string,
  isServerAction: boolean,
): Promise<NextResponse | null> {
  if (!isPostgresAuthEnabled()) return null

  const payload = await verifySessionToken(request.cookies.get(APP_SESSION_COOKIE)?.value)

  let sessionLive = false
  if (payload) {
    try {
      sessionLive = await sessionRowExists(payload)
    } catch (error) {
      console.error('sessão local:', error instanceof Error ? error.message : 'falha')
    }
  }

  const pathname = request.nextUrl.pathname
  const needsLogin = PROTECTED_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(prefix))
  const isMfaLoginPage = pathname === '/login/mfa' || pathname.startsWith('/login/mfa/')

  if (payload && !sessionLive && !isServerAction) {
    const response = needsLogin || isMfaLoginPage ? redirectTo(request, '/login') : nextWithPathname(request, correlationId)
    return clearLocalSession(response)
  }

  if (sessionLive && payload && !isServerAction) {
    const mfaPending = await sessionNeedsMfaStep(payload)
    const home = payload.biz === false ? '/home' : '/p/dashboard/home'

    if (isMfaLoginPage) {
      if (!mfaPending) return redirectTo(request, home)
      return nextWithPathname(request, correlationId)
    }

    if (AUTH_LANDING_PATHS.has(pathname)) {
      if (mfaPending) return redirectTo(request, '/login/mfa')
      return redirectTo(request, home)
    }

    if (needsLogin && mfaPending) {
      return redirectTo(request, '/login/mfa')
    }
  }

  const panelRedirect = postgresPanelRedirect(pathname)
  if (sessionLive && !isServerAction && panelRedirect) {
    return redirectTo(request, panelRedirect)
  }

  if (!sessionLive && needsLogin && !isServerAction) {
    return redirectTo(request, '/login')
  }

  return nextWithPathname(request, correlationId)
}
