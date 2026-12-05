/**
 * Modo stub de e-mail de auth (reset / invite) sem SMTP.
 *
 * Ativo quando `KLIEEN_EMAIL_MODE=log` ou quando `NODE_ENV !== 'production'`
 * (salvo se `KLIEEN_EMAIL_MODE=smtp` forçar transporte real no futuro).
 * Em produção sem flag `log`, não gera nem expõe links locais.
 */

export type DevAuthEmailKind =
  | 'password_reset'
  | 'signup'
  | 'invite'
  | 'recovery'
  | 'mfa_email_otp'

const LOCAL_RESET_PREFIX = '/auth/local-reset?token='

/** True = não chamar SMTP; gerar/logar link de ação local. */
export function isAuthEmailLogMode(): boolean {
  const mode = (process.env.KLIEEN_EMAIL_MODE ?? '').trim().toLowerCase()
  if (mode === 'log') return true
  if (mode === 'smtp') return false
  return process.env.NODE_ENV !== 'production'
}

/** Link relativo seguro de reset local (sem scheme/host). */
export function isSafeLocalPasswordResetLink(link: string | null | undefined): boolean {
  if (!link) return false
  if (!link.startsWith(LOCAL_RESET_PREFIX)) return false
  if (link.includes('//') || link.includes('\\')) return false
  const token = link.slice(LOCAL_RESET_PREFIX.length)
  return /^[A-Za-z0-9_-]{20,200}$/.test(token)
}

/**
 * Só devolve o link para a UI/redirect quando estamos em modo log.
 * Em produção (sem KLIEEN_EMAIL_MODE=log) sempre null.
 */
export function exposeLocalAuthActionLink(link: string | null | undefined): string | null {
  if (!isAuthEmailLogMode()) return null
  return isSafeLocalPasswordResetLink(link) ? link! : null
}

export function buildLocalPasswordResetLink(token: string): string {
  return `${LOCAL_RESET_PREFIX}${token}`
}

/** Log estruturado no servidor — nunca envia e-mail. */
export function logDevAuthEmail(
  kind: DevAuthEmailKind,
  to: string,
  actionLink: string | null,
): void {
  const safeTo = to.trim().toLowerCase()
  const linkPart = actionLink
    ? kind === 'mfa_email_otp'
      ? ` ${actionLink}`
      : ` link=${actionLink}`
    : kind === 'invite'
      ? ' (sem link — convite in-app / stub)'
      : kind === 'mfa_email_otp'
        ? ' (sem código — e-mail ausente ou não aplicável)'
        : ' (sem link — e-mail ausente ou não aplicável)'
  console.info(`[klieen-dev-email] kind=${kind} to=${safeTo}${linkPart}`)
}
