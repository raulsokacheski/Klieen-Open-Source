import 'server-only'

import { createAdminClient } from '@/lib/db-client/admin'
import { deliverStaffPushMessages } from '@/lib/push/fcm'
import { resolveBookingPushRecipientUserIds } from '@/lib/push/recipients'
import {
  appointmentCountLabel,
  formatTargetDateLabel,
} from '@/lib/notifications/agenda-preview-utils'

export type BookingPushEvent = 'booking_submitted' | 'booking_accepted'

type SendBookingPushParams = {
  event: BookingPushEvent
  businessId: string
  professionalId: string | null
  locationId: string | null
  patientName: string
  preferredDate: string | null
  preferredTime: string | null
  bookingId: string | null
  serviceName: string | null
}

function digitsTime(t: string | null): string {
  if (!t) return ''
  return t.slice(0, 5)
}

function buildBookingCopy(p: SendBookingPushParams): { title: string; body: string } {
  const when = [p.preferredDate, digitsTime(p.preferredTime)].filter(Boolean).join(' · ')
  const svc = p.serviceName?.trim() || 'Consulta'
  const name = p.patientName.trim() || 'Paciente'

  if (p.event === 'booking_submitted') {
    return {
      title: 'Nova solicitação de agendamento',
      body: [name, svc, when].filter(Boolean).join(' · '),
    }
  }
  return {
    title: 'Agendamento confirmado',
    body: [name, svc, when].filter(Boolean).join(' · '),
  }
}

/**
 * Fire-and-forget: não propaga erro para o fluxo de booking.
 */
export function sendBookingPushFireAndForget(params: SendBookingPushParams): void {
  void sendBookingPush(params).catch((err) => {
    console.error('[push] sendBookingPush failed', err instanceof Error ? err.message : err)
  })
}

export async function sendBookingPush(params: SendBookingPushParams): Promise<void> {
  const recipientIds = await resolveBookingPushRecipientUserIds({
    businessId: params.businessId,
    professionalId: params.professionalId,
    locationId: params.locationId,
  })
  if (recipientIds.length === 0) return

  const { title, body } = buildBookingCopy(params)
  await deliverStaffPushMessages({
    messages: recipientIds.map((userId) => ({ userId, title, body })),
    data: {
      route: '/p/dashboard/requests',
      bookingId: params.bookingId ?? '',
      event: params.event,
    },
  })
}

export type WhatsAppFailurePushReason = 'unavailable' | 'send_failed'

type WhatsAppFailurePushParams = {
  businessId: string
  professionalId: string | null
  locationId: string | null
  bookingId: string | null
  patientName: string
  preferredDate: string | null
  preferredTime: string | null
  reason: WhatsAppFailurePushReason
}

function buildWhatsAppFailureCopy(p: WhatsAppFailurePushParams): { title: string; body: string } {
  const when = [p.preferredDate, digitsTime(p.preferredTime)].filter(Boolean).join(' · ')
  // Nome do paciente: destinatários já têm acesso no painel; sem telefone/erro técnico.
  const name = p.patientName.trim() || 'Paciente'
  const detail = [name, when].filter(Boolean).join(' · ')

  if (p.reason === 'unavailable') {
    return {
      title: 'WhatsApp indisponível',
      body: detail
        ? `Não foi possível avisar o paciente · ${detail}`
        : 'Não foi possível avisar o paciente (serviço fora do ar).',
    }
  }

  return {
    title: 'Falha ao avisar no WhatsApp',
    body: detail
      ? `Mensagem ao paciente não enviada · ${detail}`
      : 'Mensagem ao paciente não enviada.',
  }
}

export function sendWhatsAppFailurePushFireAndForget(
  params: WhatsAppFailurePushParams,
): void {
  void sendWhatsAppFailurePush(params).catch((err) => {
    console.error(
      '[push] sendWhatsAppFailurePush failed',
      err instanceof Error ? err.message : err,
    )
  })
}

export async function sendWhatsAppFailurePush(
  params: WhatsAppFailurePushParams,
): Promise<void> {
  const recipientIds = await resolveBookingPushRecipientUserIds({
    businessId: params.businessId,
    professionalId: params.professionalId,
    locationId: params.locationId,
  })
  if (recipientIds.length === 0) return

  const { title, body } = buildWhatsAppFailureCopy(params)
  await deliverStaffPushMessages({
    messages: recipientIds.map((userId) => ({ userId, title, body })),
    data: {
      route: '/p/dashboard/requests',
      bookingId: params.bookingId ?? '',
      event: 'whatsapp_patient_failure',
      reason: params.reason,
    },
  })
}

type AgendaPreviewPushParams = {
  businessId: string
  professionalId: string
  professionalName: string
  targetDate: string
  appointmentCount: number
}

/**
 * Digest 18h — cópia por papel (pro = "você"; dono/secretaria = nome do pro + contagem).
 */
export async function sendAgendaPreviewPush(
  params: AgendaPreviewPushParams,
): Promise<boolean> {
  if (params.appointmentCount <= 0) return false

  const admin = createAdminClient()
  const { data: prof } = await admin
    .from('business_professionals')
    .select('linked_user_id')
    .eq('id', params.professionalId)
    .eq('business_id', params.businessId)
    .maybeSingle()

  const recipientIds = await resolveBookingPushRecipientUserIds({
    businessId: params.businessId,
    professionalId: params.professionalId,
    locationId: null,
  })
  if (recipientIds.length === 0) return false

  const proUserId =
    typeof prof?.linked_user_id === 'string' ? (prof.linked_user_id as string) : null
  const countLabel = appointmentCountLabel(params.appointmentCount)
  const dateLabel = formatTargetDateLabel(params.targetDate)
  const proName = params.professionalName.trim() || 'Profissional'
  const title = 'Agenda de amanhã'

  const messages = recipientIds.map((userId) => {
    if (proUserId && userId === proUserId) {
      return {
        userId,
        title,
        body: `Você tem ${countLabel} · ${dateLabel}`,
      }
    }
    // Dono e secretariado: contagem só deste profissional (sem agregação de outros)
    return {
      userId,
      title,
      body: `${proName}: ${countLabel} · ${dateLabel}`,
    }
  })

  const { delivered } = await deliverStaffPushMessages({
    messages,
    data: {
      route: '/p/dashboard/agenda',
      event: 'professional_agenda_preview',
      professionalId: params.professionalId,
      targetDate: params.targetDate,
    },
  })

  return delivered > 0
}
