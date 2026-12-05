import 'server-only'

import nodemailer from 'nodemailer'

import { readSmtpConfig } from '@/lib/email/smtp-config'

export type SendMailInput = {
  to: string
  subject: string
  html: string
}

export type SendMailResult = { ok: true } | { ok: false; error: string }

/** Envia um e-mail via SMTP configurado. Não loga corpo nem senha. */
export async function sendMail(input: SendMailInput): Promise<SendMailResult> {
  const config = readSmtpConfig()
  if (!config) {
    return { ok: false, error: 'Envio de e-mail não está configurado neste ambiente.' }
  }

  const to = input.to.trim().toLowerCase()
  if (!to || !to.includes('@')) {
    return { ok: false, error: 'Destinatário inválido.' }
  }

  try {
    const transport = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure,
      auth: { user: config.user, pass: config.pass },
    })

    await transport.sendMail({
      from: config.from,
      to,
      subject: input.subject,
      html: input.html,
    })
    return { ok: true }
  } catch (error) {
    console.error('[klieen-smtp] falha ao enviar:', error instanceof Error ? error.message : 'erro')
    return { ok: false, error: 'Não foi possível enviar o e-mail. Tente novamente.' }
  }
}
