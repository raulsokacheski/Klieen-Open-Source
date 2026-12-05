import { NextResponse, type NextRequest } from 'next/server'
import { CORRELATION_HEADER } from '@/lib/monitoring/types'
import { createCorrelationId, logMonitorSafe } from '@/lib/monitoring/server'
import { SLOW_MIDDLEWARE_MS } from '@/lib/monitoring/thresholds'
import { isPublicAnonymousPath, isSessionlessApiPath } from '@/lib/auth/proxy-paths'
import { continueWithPostgresSession } from '@/lib/auth/proxy-postgres'
import { APP_SESSION_COOKIE } from '@/lib/auth/session-token'
import { isPostgresAuthEnabled } from '@/lib/auth/postgres-auth'

function nextWithPathname(request: NextRequest, correlationId: string): NextResponse {
  const requestHeaders = new Headers(request.headers)
  requestHeaders.set('x-pathname', request.nextUrl.pathname)
  requestHeaders.set(CORRELATION_HEADER, correlationId)
  const response = NextResponse.next({ request: { headers: requestHeaders } })
  response.headers.set(CORRELATION_HEADER, correlationId)
  return response
}

export async function proxy(request: NextRequest) {
  const startedAt = performance.now()
  const correlationId = request.headers.get(CORRELATION_HEADER) ?? createCorrelationId()
  const pathname = request.nextUrl.pathname
  const isServerAction = request.headers.has('next-action')

  // Beacons/poll públicos: nunca pagar auth no edge (mesmo com cookie de sessão).
  if (isSessionlessApiPath(pathname) && !isServerAction) {
    const response = nextWithPathname(request, correlationId)
    finalizeProxyMonitoring(request, response, startedAt, correlationId, {
      skippedAuth: true,
      isServerAction,
    })
    return response
  }

  const postgresResponse = await continueWithPostgresSession(request, correlationId, isServerAction)
  if (postgresResponse) {
    finalizeProxyMonitoring(request, postgresResponse, startedAt, correlationId, {
      skippedAuth: false,
      isServerAction,
      hasUser: request.cookies.has(APP_SESSION_COOKIE),
      authSource: 'session',
    })
    return postgresResponse
  }

  // Sem Postgres local: não há caminho Cloud neste sandbox.
  if (
    isPublicAnonymousPath(pathname) &&
    !isServerAction
  ) {
    const response = nextWithPathname(request, correlationId)
    finalizeProxyMonitoring(request, response, startedAt, correlationId, {
      skippedAuth: true,
      isServerAction,
    })
    return response
  }

  if (!isPostgresAuthEnabled()) {
    const response = nextWithPathname(request, correlationId)
    finalizeProxyMonitoring(request, response, startedAt, correlationId, {
      skippedAuth: true,
      isServerAction,
    })
    return response
  }

  const response = nextWithPathname(request, correlationId)
  finalizeProxyMonitoring(request, response, startedAt, correlationId, {
    skippedAuth: false,
    isServerAction,
    authSource: 'none',
  })
  return response
}

function finalizeProxyMonitoring(
  request: NextRequest,
  response: NextResponse,
  startedAt: number,
  correlationId: string,
  phases?: {
    authMs?: number
    hasUser?: boolean
    isServerAction?: boolean
    skippedAuth?: boolean
    authSource?: 'claims' | 'getUser' | 'session' | 'none'
  },
): void {
  response.headers.set(CORRELATION_HEADER, correlationId)
  const durationMs = Math.round(performance.now() - startedAt)
  if (durationMs < SLOW_MIDDLEWARE_MS) return

  const authMs = phases?.authMs
  void logMonitorSafe({
    level: durationMs >= SLOW_MIDDLEWARE_MS * 2 ? 'warn' : 'info',
    type: 'slow_request',
    message: `Middleware lento: ${request.nextUrl.pathname} (${durationMs}ms)`,
    summary: `proxy ${request.method} ${request.nextUrl.pathname}`,
    durationMs,
    correlationId,
    path: request.nextUrl.pathname,
    method: request.method,
    context: {
      scope: 'middleware',
      authMs: authMs ?? null,
      otherMs: authMs != null ? Math.max(0, durationMs - authMs) : null,
      hasUser: phases?.hasUser ?? false,
      isServerAction: phases?.isServerAction ?? false,
      skippedAuth: phases?.skippedAuth ?? false,
      authSource: phases?.authSource ?? null,
    },
  })
}

export const config = {
  matcher: [
    {
      source:
        '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
}
