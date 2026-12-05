import 'server-only'

import { createHash } from 'node:crypto'

import { queryAdmin } from '@/lib/db/client'

const TOKEN_RE = /^[A-Za-z0-9_-]{20,200}$/

/** Consome o token uma vez e devolve o usuário se ainda estiver válido. */
export async function consumePasswordResetToken(
  token: string,
): Promise<{ id: string; isBusinessAccount: boolean } | null> {
  if (!TOKEN_RE.test(token)) return null
  const tokenHash = createHash('sha256').update(token).digest('hex')
  const rows = await queryAdmin<{ id: string; is_business_account: boolean }>(
    `UPDATE public.app_users
        SET password_reset_token_hash = NULL,
            password_reset_expires_at = NULL
      WHERE password_reset_token_hash = $1
        AND password_reset_expires_at > now()
      RETURNING id, is_business_account`,
    [tokenHash],
  )
  const row = rows[0]
  if (!row) return null
  return { id: row.id, isBusinessAccount: row.is_business_account }
}
