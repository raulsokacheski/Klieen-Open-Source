import 'server-only'

import { isAuthEmailLogMode, logDevAuthEmail } from '@/lib/auth/dev-email'
import { sendMail } from '@/lib/email/send-mail'
import { renderAuthEmailTemplate } from '@/lib/email/render-template'
import { isSmtpEmailConfigured } from '@/lib/email/smtp-config'
import { resolvePublicSiteOrigin } from '@/lib/site-url'

export type DeliverAuthEmailKind = 'signup' | 'invite' | 'recovery'

function siteOrigin(): string {
  return resolvePublicSiteOrigin().replace(/\/$/, '')
}

function authCallbackUrl(): string {
  return `${siteOrigin()}/auth/callback`
}

function recoveryRedirectUrl(): string {
  return `${siteOrigin()}/auth/callback/reset-password`
}

/** Pode entregar e-mail Auth (SMTP real ou modo log de desenvolvimento). */
export function canDeliverAuthEmail(): boolean {
  return isSmtpEmailConfigured() || isAuthEmailLogMode()
}

/**
 * Entrega e-mail Auth: SMTP em produção configurada; em modo log só registra no console.
 * `token` é o valor opaco colocado em `token_hash` na URL (hash fica só no banco).
 */
export async function deliverAuthEmail(input: {
  kind: DeliverAuthEmailKind
  to: string
  token: string
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const to = input.to.trim().toLowerCase()
  const site = siteOrigin()
  const callback = authCallbackUrl()

  if (input.kind === 'signup') {
    const actionLink = `${callback}?token_hash=${encodeURIComponent(input.token)}&type=signup`
    if (isAuthEmailLogMode() && !isSmtpEmailConfigured()) {
      logDevAuthEmail('signup', to, actionLink)
      return { ok: true }
    }
    const html = renderAuthEmailTemplate('confirm-signup', {
      SiteURL: site,
      TokenHash: input.token,
    })
    return sendMail({
      to,
      subject: '[Klieen] Confirme seu e-mail para finalizar o cadastro',
      html,
    })
  }

  if (input.kind === 'invite') {
    const redirectTo = callback
    const actionLink = `${redirectTo}?token_hash=${encodeURIComponent(input.token)}&type=invite`
    if (isAuthEmailLogMode() && !isSmtpEmailConfigured()) {
      logDevAuthEmail('invite', to, actionLink)
      return { ok: true }
    }
    const html = renderAuthEmailTemplate('invite', {
      RedirectTo: redirectTo,
      TokenHash: input.token,
      SiteURL: site,
    })
    return sendMail({
      to,
      subject: '[Klieen] Convite para criação de conta',
      html,
    })
  }

  // recovery
  const redirectTo = recoveryRedirectUrl()
  const actionLink = `${redirectTo}?token_hash=${encodeURIComponent(input.token)}&type=recovery`
  if (isAuthEmailLogMode() && !isSmtpEmailConfigured()) {
    logDevAuthEmail('password_reset', to, actionLink)
    return { ok: true }
  }
  const html = renderAuthEmailTemplate('recovery', {
    RedirectTo: redirectTo,
    TokenHash: input.token,
    SiteURL: site,
  })
  return sendMail({
    to,
    subject: '[Klieen] Redefinir sua senha',
    html,
  })
}
