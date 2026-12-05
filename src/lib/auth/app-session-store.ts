import 'server-only'

import { createHash } from 'node:crypto'
import { cookies } from 'next/headers'

import { query } from '@/lib/db/client'
import { SESSION_MAX_LIFETIME_SECONDS } from '@/lib/auth/session-lifetime'
import {
  APP_SESSION_COOKIE,
  sessionPayloadAal,
  signSessionToken,
  verifySessionToken,
  type SessionAal,
} from '@/lib/auth/session-token'
import type { ServerUser } from '@/lib/auth/server-user'

type UserRow = {
  id: string
  email: string
  full_name: string | null
  is_business_account: boolean
}

function cookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/',
    maxAge: SESSION_MAX_LIFETIME_SECONDS,
  }
}

function toServerUser(row: UserRow): ServerUser {
  return {
    id: row.id,
    email: row.email,
    user_metadata: {
      full_name: row.full_name ?? undefined,
      is_business_account: row.is_business_account,
    },
  }
}

export type IssueAppSessionOptions = {
  aal?: SessionAal
}

export async function issueAppSession(
  userId: string,
  isBusinessAccount = true,
  options?: IssueAppSessionOptions,
): Promise<{ token: string; expiresAt: number; aal: SessionAal } | null> {
  const sid = crypto.randomUUID()
  const exp = Math.floor(Date.now() / 1000) + SESSION_MAX_LIFETIME_SECONDS
  const aal: SessionAal = options?.aal === 'aal2' ? 'aal2' : 'aal1'
  const token = await signSessionToken({ sub: userId, sid, exp, biz: isBusinessAccount, aal })
  if (!token) return null
  const tokenHash = createHash('sha256').update(token).digest('hex')
  await query(
    `INSERT INTO public.app_sessions (id, user_id, token_hash, expires_at)
     VALUES ($1, $2, $3, to_timestamp($4))`,
    [sid, userId, tokenHash, exp],
  )
  return { token, expiresAt: exp, aal }
}

export async function createAppSession(
  userId: string,
  isBusinessAccount = true,
  options?: IssueAppSessionOptions,
): Promise<void> {
  const issued = await issueAppSession(userId, isBusinessAccount, options)
  if (!issued) throw new Error('SESSION_SECRET não configurada')
  const store = await cookies()
  store.set(APP_SESSION_COOKIE, issued.token, cookieOptions())
}

/** Reassina o token com aal2 (mesmo sid) e atualiza token_hash. */
export async function elevateSessionTokenToAal2(token: string): Promise<string | null> {
  const payload = await verifySessionToken(token)
  if (!payload) return null
  if (sessionPayloadAal(payload) === 'aal2') return token

  const nextToken = await signSessionToken({
    sub: payload.sub,
    sid: payload.sid,
    exp: payload.exp,
    biz: payload.biz,
    aal: 'aal2',
  })
  if (!nextToken) return null

  const tokenHash = createHash('sha256').update(nextToken).digest('hex')
  const updated = await query<{ id: string }>(
    `UPDATE public.app_sessions
        SET token_hash = $2
      WHERE id = $1
        AND user_id = $3
        AND expires_at > now()
      RETURNING id`,
    [payload.sid, tokenHash, payload.sub],
  )
  if (!updated[0]) return null
  return nextToken
}

/** Eleva a sessão do cookie atual para AAL2 (após MFA no login). */
export async function elevateAppSessionToAal2(): Promise<boolean> {
  const store = await cookies()
  const current = store.get(APP_SESSION_COOKIE)?.value
  if (!current) return false
  const next = await elevateSessionTokenToAal2(current)
  if (!next) return false
  if (next !== current) {
    await setAppSessionCookie(next)
  }
  return true
}

/** Define o cookie de sessão (após emissão ou elevação AAL2). */
export async function setAppSessionCookie(token: string): Promise<void> {
  const store = await cookies()
  store.set(APP_SESSION_COOKIE, token, cookieOptions())
}

export async function readAppUserByToken(token: string): Promise<UserRow | null> {
  const payload = await verifySessionToken(token)
  if (!payload) return null
  const rows = await query<UserRow>(
    `SELECT u.id, u.email, u.full_name, u.is_business_account
       FROM public.app_sessions s
       JOIN public.app_users u ON u.id = s.user_id
      WHERE s.id = $1
        AND s.user_id = $2
        AND s.expires_at > now()`,
    [payload.sid, payload.sub],
  )
  return rows[0] ?? null
}

export async function readAppSessionUser(): Promise<ServerUser | null> {
  const store = await cookies()
  const payload = await verifySessionToken(store.get(APP_SESSION_COOKIE)?.value)
  if (!payload) return null

  const rows = await query<UserRow>(
    `SELECT u.id, u.email, u.full_name, u.is_business_account
       FROM public.app_sessions s
       JOIN public.app_users u ON u.id = s.user_id
      WHERE s.id = $1
        AND s.user_id = $2
        AND s.expires_at > now()`,
    [payload.sid, payload.sub],
  )
  const row = rows[0]
  return row ? toServerUser(row) : null
}

export async function destroyAppSession(): Promise<void> {
  const store = await cookies()
  const payload = await verifySessionToken(store.get(APP_SESSION_COOKIE)?.value)
  if (payload) {
    await query('DELETE FROM public.app_sessions WHERE id = $1', [payload.sid])
  }
  store.delete(APP_SESSION_COOKIE)
}
