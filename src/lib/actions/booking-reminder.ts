'use server'

import { createClient } from '@/lib/db-client/server'
import { resolveOperationalCallerCtx } from '@/lib/dashboard/caller-scope'
import { scopeBookingRequestQuery } from '@/lib/dashboard/operational-booking-scope'
import { buildReminderPayloadFromBookingRow } from '@/lib/actions/booking-request'
import { sendManualBookingReminderNative } from '@/lib/notifications/booking-channel'
import { toSimpleBookingReminderUserError } from '@/lib/notifications/reminder-user-error'

export async function sendBookingReminderAction(bookingRequestId: string): Promise<{ error?: string; success?: true }> {
  if (!bookingRequestId) {
    return { error: toSimpleBookingReminderUserError('Consulta inválida.') }
  }
  const ctx = await resolveOperationalCallerCtx()
  if (!ctx) {
    return { error: toSimpleBookingReminderUserError('Negócio não encontrado.') }
  }

  const supabase = await createClient()
  let query = supabase
    .from('booking_requests')
    .select(
      'id, business_id, user_id, patient_name, patient_phone, preferred_date, preferred_time, service_id, service_name, service_duration_min, location_id, location_name, professional_id, professional_name, notes, patient_convenio, status, patient_email, patient_birth_date, contact_phone_available',
    )
    .eq('id', bookingRequestId)
    .eq('business_id', ctx.businessId)
  query = scopeBookingRequestQuery(query, ctx)

  const { data, error } = await query.maybeSingle()
  if (error || !data) {
    return { error: toSimpleBookingReminderUserError('Consulta não encontrada.') }
  }

  const templateVarsPayload = await buildReminderPayloadFromBookingRow(
    data as Record<string, unknown>,
    'booking_reminder',
  )

  const result = await sendManualBookingReminderNative({
    businessId: ctx.businessId,
    bookingRequestId: String(data.id),
    templateVarsPayload,
  })

  if (result.error) {
    return { error: toSimpleBookingReminderUserError(result.error) }
  }
  return { success: true }
}
