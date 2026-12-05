import 'server-only'

import { createAdminClient } from '@/lib/db-client/admin'

export type BookingNativeAudience = 'patient' | 'professional' | 'professional_on_patient_failure'
export type BookingNativeStatus = 'success' | 'error' | 'skipped'

function truncate(value: string | null | undefined, max: number): string | null {
  const raw = value?.trim()
  if (!raw) return null
  if (raw.length <= max) return raw
  return `${raw.slice(0, max - 3)}...`
}

/** Fire-and-forget; falhas só em console para não travar fluxo de agendamento. */
export async function insertBookingNativeNotificationLog(params: {
  businessId: string
  webhookEvent: string
  bookingRequestId?: string | null
  audience: BookingNativeAudience
  status: BookingNativeStatus
  errorMessage?: string | null
  recipientSent?: string | null
  deliveryNote?: string | null
  messageBody?: string | null
}): Promise<void> {
  const error_message = truncate(params.errorMessage, 1200)
  const recipient_sent = truncate(params.recipientSent, 120)
  const delivery_note = truncate(params.deliveryNote, 1200)
  const message_body = truncate(params.messageBody, 4000)

  try {
    const admin = createAdminClient()
    const { error } = await admin.from('booking_native_notification_logs').insert({
      business_id: params.businessId,
      booking_request_id: params.bookingRequestId ?? null,
      webhook_event: params.webhookEvent,
      audience: params.audience,
      status: params.status,
      error_message,
      recipient_sent,
      delivery_note,
      message_body,
    })
    if (error) console.error('[insertBookingNativeNotificationLog]', error.message)
  } catch (e) {
    console.error('[insertBookingNativeNotificationLog]', e)
  }
}
