import { createAdminClient } from '@/lib/db-client/admin'
import { resolvePublicSiteOrigin } from '@/lib/site-url'

export type AuthInviteTarget = {
  id: string
  emailConfirmedAt: string | null
  lastSignInAt: string | null
} | null

export type AuthInviteEmailKind = 'invite' | 'reinvite' | 'recovery' | 'in_app'

export type SendAuthInviteEmailResult =
  | { error: string; emailConfigured?: false }
  | { success: true; kind: 'invite' | 'recovery' | 'in_app' }

function mapAuthMailError(message: string | undefined): string {
  const msg = (message ?? '').toLowerCase()
  if (
    msg.includes('rate limit') ||
    msg.includes('security purposes') ||
    msg.includes('over_email_send_rate_limit')
  ) {
    return 'Muitas tentativas. Aguarde alguns minutos e tente novamente.'
  }
  return 'Não foi possível enviar o e-mail de convite. Tente novamente.'
}

function alreadyRegistered(message: string | undefined): boolean {
  const msg = (message ?? '').toLowerCase()
  return (
    msg.includes('already been registered') ||
    msg.includes('already registered') ||
    msg.includes('user already exists')
  )
}

function transportMissing(message: string | undefined): boolean {
  const msg = (message ?? '').toLowerCase()
  return msg.includes('não está configurado') || msg.includes('nao esta configurado')
}

/** Decide se o Auth deve enviar convite, recovery, ou só o convite in-app. */
export function resolveAuthInviteEmailKind(user: AuthInviteTarget): AuthInviteEmailKind {
  if (!user) return 'invite'
  if (user.lastSignInAt) return 'in_app'
  if (!user.emailConfirmedAt) return 'reinvite'
  return 'recovery'
}

function inviteRedirectTo(): string {
  return `${resolvePublicSiteOrigin().replace(/\/$/, '')}/auth/callback`
}

function recoveryRedirectTo(): string {
  return `${resolvePublicSiteOrigin().replace(/\/$/, '')}/auth/callback/reset-password`
}

async function inviteByEmail(
  email: string,
): Promise<{ error?: string; alreadyExists?: boolean; unconfigured?: boolean }> {
  const admin = createAdminClient()
  const { error } = await admin.auth.admin.inviteUserByEmail(email, {
    redirectTo: inviteRedirectTo(),
  })
  if (!error) return {}
  if (alreadyRegistered(error.message)) return { alreadyExists: true }
  if (transportMissing(error.message)) return { unconfigured: true }
  return { error: mapAuthMailError(error.message) }
}

async function deleteUnconfirmedUser(userId: string): Promise<{ error: string } | { success: true }> {
  const admin = createAdminClient()
  const { error } = await admin.auth.admin.deleteUser(userId)
  if (error) return { error: 'Não foi possível renovar o convite. Tente novamente.' }
  return { success: true }
}

async function sendRecoveryEmail(
  email: string,
): Promise<{ error: string; unconfigured?: boolean } | { success: true }> {
  const admin = createAdminClient()
  // Modo log: token + link local. Com KLIEEN_EMAIL_MODE=smtp: e-mail via Hostinger/SMTP.
  const { error } = await admin.auth.resetPasswordForEmail(email, {
    redirectTo: recoveryRedirectTo(),
  })
  if (error) {
    if (transportMissing(error.message)) return { error: error.message, unconfigured: true }
    return { error: mapAuthMailError(error.message) }
  }
  return { success: true }
}

/**
 * Envia (ou reenvia) o e-mail Auth para quem ainda não tem conta ativa.
 * Conta que já fez login: não manda e-mail — o convite aparece no painel.
 *
 * Com SMTP (`KLIEEN_EMAIL_MODE=smtp` + SMTP_*): envia convite Auth / recovery.
 * Sem SMTP: `emailConfigured: false` e fallback in-app quando já existe user.
 * Modo log: recovery com link `/auth/local-reset`; convite Auth gera link no console.
 */
export async function sendAuthInviteEmail(
  email: string,
  user: AuthInviteTarget,
): Promise<SendAuthInviteEmailResult> {
  const kind = resolveAuthInviteEmailKind(user)

  if (kind === 'in_app') {
    return { success: true, kind: 'in_app' }
  }

  if (kind === 'recovery') {
    const sent = await sendRecoveryEmail(email)
    if ('error' in sent) {
      if (sent.unconfigured && user) return { success: true, kind: 'in_app' }
      return { error: sent.error }
    }
    return { success: true, kind: 'recovery' }
  }

  if (kind === 'reinvite' && user) {
    const probe = await inviteByEmail(email)
    if (probe.unconfigured) return { success: true, kind: 'in_app' }
    if (probe.error) return { error: probe.error }
    if (!probe.alreadyExists) return { success: true, kind: 'invite' }
    const deleted = await deleteUnconfirmedUser(user.id)
    if ('error' in deleted) return deleted
  }

  const invited = await inviteByEmail(email)
  if (invited.unconfigured) {
    if (user) return { success: true, kind: 'in_app' }
    return {
      error: 'Envio de e-mail não está configurado neste ambiente.',
      emailConfigured: false,
    }
  }
  if (invited.error) return { error: invited.error }

  if (invited.alreadyExists) {
    if (user && !user.lastSignInAt) {
      const deleted = await deleteUnconfirmedUser(user.id)
      if ('error' in deleted) return deleted
      const retry = await inviteByEmail(email)
      if (retry.unconfigured) return { success: true, kind: 'in_app' }
      if (retry.error) return { error: retry.error }
      if (retry.alreadyExists) {
        return { error: 'Não foi possível enviar o e-mail de convite. Tente novamente.' }
      }
      return { success: true, kind: 'invite' }
    }
    const recovered = await sendRecoveryEmail(email)
    if ('error' in recovered) {
      if (recovered.unconfigured) {
        return user
          ? { success: true, kind: 'in_app' }
          : { error: 'Envio de e-mail não está configurado neste ambiente.', emailConfigured: false }
      }
      return { error: recovered.error }
    }
    return { success: true, kind: 'recovery' }
  }

  return { success: true, kind: 'invite' }
}
