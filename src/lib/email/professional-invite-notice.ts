import 'server-only'

import { isAuthEmailLogMode } from '@/lib/auth/dev-email'
import { renderAuthEmailTemplate } from '@/lib/email/render-template'
import { sendMail } from '@/lib/email/send-mail'
import { isSmtpEmailConfigured } from '@/lib/email/smtp-config'
import { resolvePublicSiteOrigin } from '@/lib/site-url'

export type ProfessionalInviteNoticeInput = {
  to: string
  businessName: string
  profileName: string
}

export type ProfessionalInviteNoticeResult = { ok: true } | { ok: false; error: string }

function siteOrigin(): string {
  return resolvePublicSiteOrigin().replace(/\/$/, '')
}

/**
 * Aviso por e-mail para quem já tem conta ativa: convite no painel, CTA = /login (sem magic link).
 * Modo log sem SMTP: só registra no console e retorna ok.
 */
export async function sendProfessionalInviteNoticeEmail(
  input: ProfessionalInviteNoticeInput,
): Promise<ProfessionalInviteNoticeResult> {
  const to = input.to.trim().toLowerCase()
  if (!to || !to.includes('@')) {
    return { ok: false, error: 'Destinatário inválido.' }
  }

  const businessName = input.businessName.trim() || 'um negócio'
  const profileName = input.profileName.trim() || 'perfil'
  const site = siteOrigin()
  const loginUrl = `${site}/login`

  if (isAuthEmailLogMode() && !isSmtpEmailConfigured()) {
    console.info(
      `[klieen-dev-email] kind=professional_invite_notice to=${to} business=${businessName} profile=${profileName} login=${loginUrl}`,
    )
    return { ok: true }
  }

  if (!isSmtpEmailConfigured()) {
    return { ok: false, error: 'Envio de e-mail não está configurado neste ambiente.' }
  }

  const html = renderAuthEmailTemplate('professional-invite-notice', {
    BusinessName: businessName,
    ProfileName: profileName,
    LoginURL: loginUrl,
    SiteURL: site,
  })

  return sendMail({
    to,
    subject: `[Klieen] Você foi convidado para ${businessName}`,
    html,
  })
}
