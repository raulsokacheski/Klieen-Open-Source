import 'server-only'

import { createHmac, timingSafeEqual } from 'crypto'
import { cookies } from 'next/headers'

export const BETA_PENDING_COOKIE = 'klieen_beta_pending'

const COOKIE_TTL_SEC = 10 * 60

function getBetaCookieSecret(): string {
  const secret = process.env.BETA_PENDING_SECRET ?? process.env.SUPABASE_SECRET_KEY
  if (!secret) {
    throw new Error('Missing BETA_PENDING_SECRET or SUPABASE_SECRET_KEY')
  }
  return secret
}

function signPayload(codeId: string): string {
  return createHmac('sha256', getBetaCookieSecret()).update(codeId).digest('hex')
}

export function buildBetaPendingCookieValue(codeId: string): string {
  return `${codeId}.${signPayload(codeId)}`
}

export function parseBetaPendingCookieValue(raw: string | undefined): string | null {
  if (!raw) return null
  const [codeId, sig] = raw.split('.')
  if (!codeId || !sig) return null
  const expected = signPayload(codeId)
  try {
    const a = Buffer.from(sig, 'hex')
    const b = Buffer.from(expected, 'hex')
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null
  } catch {
    return null
  }
  return codeId
}

export async function setBetaPendingCookie(codeId: string): Promise<void> {
  const store = await cookies()
  store.set(BETA_PENDING_COOKIE, buildBetaPendingCookieValue(codeId), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: COOKIE_TTL_SEC,
    path: '/',
  })
}

export async function readBetaPendingCookieCodeId(): Promise<string | null> {
  const store = await cookies()
  return parseBetaPendingCookieValue(store.get(BETA_PENDING_COOKIE)?.value)
}

export async function clearBetaPendingCookie(): Promise<void> {
  const store = await cookies()
  store.delete(BETA_PENDING_COOKIE)
}
