import type { BookingNativeNotificationLogView } from '@/lib/actions/admin'
import { formatBrazilPhoneForDisplay } from '@/lib/phone/brazil-mobile-alternate'
import { normalizeBrazilPhoneDigits } from '@/lib/phone/normalize-brazil-phone'

export const AUDIENCE_PT: Record<string, string> = {
  patient: 'Paciente',
  professional: 'Profissional',
  professional_on_patient_failure: 'Profissional · falha ao paciente',
}

export const STATUS_PT: Record<string, string> = {
  success: 'Sucesso',
  error: 'Erro',
  skipped: 'Não aplicável',
}

export const EVENT_PT: Record<string, string> = {
  booking_submitted: 'Pedido enviado',
  booking_accepted: 'Agendamento confirmado',
  booking_cancelled: 'Agendamento cancelado',
  booking_rescheduled: 'Agendamento reagendado',
  booking_reminder_24h: 'Lembrete automático — 24h',
  booking_reminder_near: 'Lembrete automático — antes',
  booking_reminder: 'Lembrete manual',
  professional_agenda_preview: 'Aviso de agenda — dia seguinte',
}

export function formatLogDateTime(value: string): string {
  return new Date(value).toLocaleString('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'medium',
  })
}

export function formatPhone(value: string | null | undefined): string {
  return formatBrazilPhoneForDisplay(String(value ?? '').trim())
}

export function recipientDigits(recipientSent: string | null): string | null {
  const raw = String(recipientSent ?? '').trim()
  if (!raw) return null
  const digits = raw.replace(/@.*$/i, '').replace(/\D/g, '')
  return digits || null
}

export function formatRecipientSent(recipientSent: string | null): string {
  const digits = recipientDigits(recipientSent)
  if (!digits) return '—'
  return formatBrazilPhoneForDisplay(digits)
}

function destinationPhone(log: BookingNativeNotificationLogView): string | null {
  if (log.audience === 'patient') return log.patient_phone
  return log.professional_phone
}

function destinationName(log: BookingNativeNotificationLogView): string {
  if (log.audience === 'patient') {
    return log.patient_name?.trim() || 'Paciente'
  }
  return log.professional_name?.trim() || 'Profissional'
}

function formatIntegrationSubtitle(log: BookingNativeNotificationLogView): string {
  const provider = log.messaging_provider_label?.trim() || 'Evolution'
  const instance = log.sender_instance_name?.trim()
  if (instance) return `${provider} · ${instance}`
  return provider
}

function senderPhoneLine(log: BookingNativeNotificationLogView): string | null {
  const display = log.sender_phone_display?.trim()
  return display || null
}

/** Origem do envio (oficial KLIEEN vs WhatsApp particular da clínica). */
export function getLogFromLabel(log: BookingNativeNotificationLogView): {
  title: string
  subtitle: string
} {
  const provider = log.messaging_provider_label?.trim() || 'Evolution'
  const clinicName = log.business_name?.trim() || 'Clínica'

  if (log.current_delivery_origin === 'client_whatsapp') {
    const phone = senderPhoneLine(log)
    return {
      title: `Particular (${clinicName})`,
      subtitle: phone ? `${formatIntegrationSubtitle(log)} · ${phone}` : formatIntegrationSubtitle(log),
    }
  }

  const phone = senderPhoneLine(log)
  const instance = log.sender_instance_name?.trim()
  if (phone) {
    return {
      title: `OFICIAL Klieen (${provider})`,
      subtitle: instance ? `${phone} · ${provider} · ${instance}` : `${phone} · ${provider}`,
    }
  }
  return {
    title: `OFICIAL Klieen (${provider})`,
    subtitle: instance ? `${provider} · ${instance}` : provider,
  }
}

/** Destino (pessoa + número do cadastro). */
export function getLogToLabel(log: BookingNativeNotificationLogView): {
  title: string
  subtitle: string
} {
  const phone = formatPhone(destinationPhone(log))
  const audience = AUDIENCE_PT[log.audience] ?? log.audience

  return {
    title: destinationName(log),
    subtitle: phone !== '—' ? `${audience} · ${phone}` : audience,
  }
}

/** Número efetivamente usado na Evolution, se diferente do cadastro. */
export function sentDiffersFromCadastro(log: BookingNativeNotificationLogView): boolean {
  const cadastro =
    normalizeBrazilPhoneDigits(String(destinationPhone(log) ?? '').trim()) ||
    String(destinationPhone(log) ?? '').replace(/\D/g, '')
  const sent = recipientDigits(log.recipient_sent)
  return Boolean(cadastro && sent && cadastro !== sent)
}

export function getOriginChannelLabel(
  origin: BookingNativeNotificationLogView['current_delivery_origin'],
  businessName?: string | null,
  providerLabel?: string | null,
): string {
  const provider = providerLabel?.trim() || 'Evolution'
  if (origin === 'client_whatsapp') {
    const name = businessName?.trim()
    return name ? `Particular (${name})` : 'Particular'
  }
  return `OFICIAL Klieen (${provider})`
}
