import type { SupabaseClient } from '@supabase/supabase-js'
import type { NextRequest, NextResponse } from 'next/server'

import { isPostgresAuthEnabled } from '@/lib/auth/postgres-auth'
import { APP_SESSION_COOKIE } from '@/lib/auth/session-token'
import { createPgSupabase } from '@/lib/db/pg-supabase'

export type RouteHandlerCookie = {
  name: string
  value: string
  options?: Record<string, unknown>
}

export function applyRouteHandlerCookies(
  response: NextResponse,
  cookiesToSet: RouteHandlerCookie[],
): NextResponse {
  cookiesToSet.forEach(({ name, value, options }) => {
    response.cookies.set(name, value, options as Parameters<typeof response.cookies.set>[2])
  })
  return response
}

/**
 * Cliente para route handlers — sempre Postgres local (cookie de sessão app).
 * `onCookiesWritten` permanece por compat de assinatura; no adaptador local não há refresh SSR Cloud.
 */
export function createSupabaseRouteHandlerClient(
  request: NextRequest,
  _onCookiesWritten: (cookies: RouteHandlerCookie[]) => void,
): SupabaseClient {
  if (!isPostgresAuthEnabled()) {
    throw new Error(
      'Postgres local é obrigatório neste sandbox (DATABASE_URL / POSTGRES_HOST). Supabase Cloud não é suportado.',
    )
  }

  return createPgSupabase({
    userId: null,
    accessToken: request.cookies.get(APP_SESSION_COOKIE)?.value ?? null,
  }) as unknown as SupabaseClient
}

/** Acumula cookies de auth até montar o NextResponse final do route handler. */
export function createRouteHandlerCookieJar() {
  const jar: RouteHandlerCookie[] = []
  return {
    collect: (cookiesToSet: RouteHandlerCookie[]) => {
      jar.push(...cookiesToSet)
    },
    applyTo(response: NextResponse) {
      return applyRouteHandlerCookies(response, jar)
    },
  }
}
