import 'server-only'

import { createHash, randomBytes } from 'node:crypto'

import { queryAdmin } from '@/lib/db/client'

const TOKEN_RE = /^[A-Za-z0-9_-]{20,200}$/
const TTL = "interval '24 hours'"

export type AuthEmailTokenKind = 'signup' | 'invite'

export function generateAuthEmailToken(): string {
  return randomBytes(32).toString('base64url')
}

export function hashAuthEmailToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

export function isAuthEmailTokenShape(token: string): boolean {
  return TOKEN_RE.test(token)
}

/** Grava token de confirmação de cadastro; devolve o valor opaco para o e-mail. */
export async function issueSignupConfirmToken(userId: string): Promise<string> {
  const token = generateAuthEmailToken()
  const tokenHash = hashAuthEmailToken(token)
  await queryAdmin(
    `UPDATE public.app_users
        SET email_confirm_token_hash = $2,
            email_confirm_expires_at = now() + ${TTL},
            updated_at = now()
      WHERE id = $1`,
    [userId, tokenHash],
  )
  return token
}

/** Grava token de convite Auth; devolve o valor opaco para o e-mail. */
export async function issueInviteToken(userId: string): Promise<string> {
  const token = generateAuthEmailToken()
  const tokenHash = hashAuthEmailToken(token)
  await queryAdmin(
    `UPDATE public.app_users
        SET invite_token_hash = $2,
            invite_token_expires_at = now() + ${TTL},
            updated_at = now()
      WHERE id = $1`,
    [userId, tokenHash],
  )
  return token
}

export type ConsumedAuthEmailUser = {
  id: string
  isBusinessAccount: boolean
  email: string
}

/** Consome token de signup/invite uma vez e marca e-mail como confirmado. */
export async function consumeSignupOrInviteToken(
  kind: AuthEmailTokenKind,
  token: string,
): Promise<ConsumedAuthEmailUser | null> {
  if (!isAuthEmailTokenShape(token)) return null
  const tokenHash = hashAuthEmailToken(token)
  const hashCol = kind === 'signup' ? 'email_confirm_token_hash' : 'invite_token_hash'
  const expCol = kind === 'signup' ? 'email_confirm_expires_at' : 'invite_token_expires_at'

  const rows = await queryAdmin<ConsumedAuthEmailUser & { id: string }>(
    `UPDATE public.app_users
        SET email_confirmed_at = COALESCE(email_confirmed_at, now()),
            email_confirm_token_hash = NULL,
            email_confirm_expires_at = NULL,
            invite_token_hash = NULL,
            invite_token_expires_at = NULL,
            updated_at = now()
      WHERE ${hashCol} = $1
        AND ${expCol} > now()
      RETURNING id, is_business_account AS "isBusinessAccount", email`,
    [tokenHash],
  )
  const row = rows[0]
  if (!row) return null

  await queryAdmin(
    `UPDATE auth.users
        SET email_confirmed_at = COALESCE(email_confirmed_at, now()),
            updated_at = now()
      WHERE id = $1`,
    [row.id],
  )
  return row
}
