import type { SupabaseClient, User } from '@supabase/supabase-js'
import { NextRequest } from 'next/server'
import { isMfaGateActive } from '@/lib/auth/mfa-fallback'
import { MFA_GRANT_HEADER } from '@/lib/auth/mfa-grant'
import { isPostgresAuthEnabled } from '@/lib/auth/postgres-auth'
import { createPgSupabase } from '@/lib/db/pg-supabase'

export type MobileAuthErrorCode = 'missing_auth' | 'invalid_token' | 'mfa_required'

export type MobileAuthResult = {
  user: User | null
  token: string | null
  error: string | null
  errorCode: MobileAuthErrorCode | null
}

function assertPostgresSandbox() {
  if (!isPostgresAuthEnabled()) {
    throw new Error(
      'Postgres local é obrigatório neste sandbox (DATABASE_URL / POSTGRES_HOST). Supabase Cloud não é suportado.',
    )
  }
}

/**
 * Cliente para rotas mobile — Bearer token, sem cookies.
 * Sempre adaptador Postgres local.
 */
export function createMobileClient(): SupabaseClient {
  assertPostgresSandbox()
  return createPgSupabase({ userId: null }) as unknown as SupabaseClient
}

export function extractBearerToken(req: NextRequest): string | null {
  const auth = req.headers.get('authorization')
  if (!auth?.startsWith('Bearer ')) return null
  return auth.slice(7)
}

/** Grant MFA temporário (backup / e-mail) — header do app mobile. */
export function extractMfaGrantToken(req: NextRequest): string | null {
  const raw = req.headers.get(MFA_GRANT_HEADER)?.trim()
  return raw || null
}

/**
 * Cliente autenticado como o usuário do Bearer (RLS via JWT/sessão local).
 */
export function createMobileUserClient(accessToken: string): SupabaseClient {
  assertPostgresSandbox()
  return createPgSupabase({ userId: null, accessToken }) as unknown as SupabaseClient
}

/**
 * Valida Bearer token; exige sessão com MFA concluído (AAL2) quando o usuário tem TOTP ativo.
 */
export async function getMobileUser(req: NextRequest): Promise<MobileAuthResult> {
  const base = await getMobileUserFromToken(req)
  if (base.error || !base.user || !base.token) return base

  const userClient = createMobileUserClient(base.token)
  const grantToken = extractMfaGrantToken(req)
  if (await isMfaGateActive(userClient, base.user.id, grantToken)) {
    return {
      user: null,
      token: null,
      error: 'MFA verification required',
      errorCode: 'mfa_required',
    }
  }

  return { user: base.user, token: base.token, error: null, errorCode: null }
}

/** Token válido após senha; endpoints MFA (TOTP, e-mail ou backup). */
export async function getMobileUserForMfaVerify(req: NextRequest): Promise<MobileAuthResult> {
  const base = await getMobileUserFromToken(req)
  if (base.error || !base.user || !base.token) return base

  const userClient = createMobileUserClient(base.token)
  const grantToken = extractMfaGrantToken(req)
  if (!(await isMfaGateActive(userClient, base.user.id, grantToken))) {
    return {
      user: null,
      token: null,
      error: 'MFA already verified for this session',
      errorCode: 'invalid_token',
    }
  }

  return { user: base.user, token: base.token, error: null, errorCode: null }
}

async function getMobileUserFromToken(req: NextRequest): Promise<MobileAuthResult> {
  const token = extractBearerToken(req)
  if (!token) {
    return {
      user: null,
      token: null,
      error: 'Missing Authorization header',
      errorCode: 'missing_auth',
    }
  }

  const supabase = createMobileClient()
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser(token)

  if (error || !user) {
    return {
      user: null,
      token: null,
      error: 'Invalid or expired token',
      errorCode: 'invalid_token',
    }
  }

  return { user, token, error: null, errorCode: null }
}
