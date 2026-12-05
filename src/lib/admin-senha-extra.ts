import 'server-only'
import { timingSafeEqual } from 'node:crypto'

/**
 * Senha extra para ações administrativas críticas (ex.: redefinir senha de cliente).
 * Defina ADMIN_SENHA_EXTRA no servidor — nunca use NEXT_PUBLIC_.
 */
export function isAdminSenhaExtraConfigured(): boolean {
  const secret = process.env.ADMIN_SENHA_EXTRA?.trim()
  return !!secret && secret.length >= 12
}

export function verifyAdminSenhaExtra(candidate: string | null | undefined): boolean {
  const secret = process.env.ADMIN_SENHA_EXTRA?.trim()
  if (!secret || !candidate) return false

  const a = Buffer.from(secret, 'utf8')
  const b = Buffer.from(candidate, 'utf8')
  if (a.length !== b.length) return false

  return timingSafeEqual(a, b)
}
