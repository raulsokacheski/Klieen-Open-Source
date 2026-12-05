'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/db-client/server'
import {
  buildAcceptedNotificationPayloadFromBookingRow,
} from '@/lib/actions/booking-request'
import { resolveOperationalCallerCtx } from '@/lib/dashboard/caller-scope'
import { scopeBookingRequestQuery } from '@/lib/dashboard/operational-booking-scope'
import { sendManualBookingAcceptedNative } from '@/lib/notifications/booking-channel'
import { fetchPatientConfirmationFailedBookingIds } from '@/lib/notifications/booking-confirmation-delivery-status'
import { toSimpleBookingReminderUserError } from '@/lib/notifications/reminder-user-error'

const BOOKING_ROW_SELECT =
  'id, business_id, user_id, patient_name, patient_phone, patient_email, patient_birth_date, patient_convenio, preferred_date, preferred_time, service_id, service_name, service_duration_min, location_id, location_name, professional_id, professional_name, notes, status'

const BOOKING_ROW_SELECT_NO_GUEST_COLS =
  'id, business_id, user_id, patient_name, patient_phone, patient_convenio, preferred_date, preferred_time, service_id, service_name, service_duration_min, location_id, location_name, professional_id, professional_name, notes, status'

function isMissingGuestContactColumn(message: string | undefined): boolean {
  return /patient_email|patient_birth_date/i.test(message ?? '')
}

/** Reenvia manualmente a mensagem de confirmação (`booking_accepted`) ao paciente. */
export async function resendBookingAcceptedWhatsAppAction(
  bookingRequestId: string,
): Promise<{ error?: string; success?: true }> {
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
    .select(BOOKING_ROW_SELECT)
    .eq('id', bookingRequestId)
    .eq('business_id', ctx.businessId)
  query = scopeBookingRequestQuery(query, ctx)

  let { data, error } = await query.maybeSingle()
  if (error && isMissingGuestContactColumn(error.message)) {
    let fallback = supabase
      .from('booking_requests')
      .select(BOOKING_ROW_SELECT_NO_GUEST_COLS)
      .eq('id', bookingRequestId)
      .eq('business_id', ctx.businessId)
    fallback = scopeBookingRequestQuery(fallback, ctx)
    const retry = await fallback.maybeSingle()
    data = retry.data
      ? {
          ...retry.data,
          patient_email: null,
          patient_birth_date: null,
        }
      : null
    error = retry.error
  }
  if (error || !data) {
    return { error: toSimpleBookingReminderUserError('Consulta não encontrada.') }
  }

  if (data.status !== 'scheduled') {
    return {
      error: toSimpleBookingReminderUserError(
        'Só é possível reenviar a confirmação para consultas já agendadas.',
      ),
    }
  }

  const payload = await buildAcceptedNotificationPayloadFromBookingRow(data as Record<string, unknown>)
  const result = await sendManualBookingAcceptedNative({
    businessId: ctx.businessId,
    bookingRequestId: String(data.id),
    templateVarsPayload: payload,
  })

  if (result.error) {
    return { error: toSimpleBookingReminderUserError(result.error) }
  }

  revalidatePath('/p/dashboard/agenda')
  revalidatePath('/p/dashboard/consultas')
  revalidatePath('/p/dashboard/session')
  return { success: true }
}

/**
 * IDs de consultas agendadas cujo último WhatsApp de confirmação falhou.
 * Usado após o first paint da agenda (enrich sob demanda).
 */
export async function getConfirmationWhatsAppFailedIdsAction(
  bookingIds: string[],
): Promise<{ failedIds: string[] } | { error: string }> {
  const ctx = await resolveOperationalCallerCtx()
  if (!ctx) {
    return { error: toSimpleBookingReminderUserError('Negócio não encontrado.') }
  }

  const ids = [...new Set(bookingIds.filter((id) => typeof id === 'string' && id.length > 0))].slice(
    0,
    500,
  )
  if (ids.length === 0) return { failedIds: [] }

  const failed = await fetchPatientConfirmationFailedBookingIds(ctx.businessId, ids)
  return { failedIds: [...failed] }
}
