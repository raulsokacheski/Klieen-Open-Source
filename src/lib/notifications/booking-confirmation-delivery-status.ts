import 'server-only'

import { createAdminClient } from '@/lib/db-client/admin'
import type { BookingRequest } from '@/lib/actions/booking-request'

const LOG_CHUNK_SIZE = 80

type LogRow = {
  booking_request_id: string | null
  status: string
  created_at: string
}

/**
 * IDs em que o último log `booking_accepted` ao paciente terminou em erro.
 * Usa service role — tabela de logs sem grant para authenticated.
 */
export async function fetchPatientConfirmationFailedBookingIds(
  businessId: string,
  bookingRequestIds: string[],
): Promise<Set<string>> {
  const uniqueIds = [...new Set(bookingRequestIds.filter(Boolean))]
  if (!businessId || uniqueIds.length === 0) return new Set()

  const admin = createAdminClient()
  const latestByBooking = new Map<string, LogRow>()

  for (let i = 0; i < uniqueIds.length; i += LOG_CHUNK_SIZE) {
    const chunk = uniqueIds.slice(i, i + LOG_CHUNK_SIZE)
    const { data, error } = await admin
      .from('booking_native_notification_logs')
      .select('booking_request_id, status, created_at')
      .eq('business_id', businessId)
      .in('booking_request_id', chunk)
      .eq('webhook_event', 'booking_accepted')
      .eq('audience', 'patient')
      .order('created_at', { ascending: false })

    if (error) {
      console.error('[fetchPatientConfirmationFailedBookingIds]', error.message)
      continue
    }

    for (const row of (data ?? []) as LogRow[]) {
      const bookingId = row.booking_request_id?.trim()
      if (!bookingId || latestByBooking.has(bookingId)) continue
      latestByBooking.set(bookingId, row)
    }
  }

  const failed = new Set<string>()
  for (const [bookingId, row] of latestByBooking) {
    if (row.status === 'error') failed.add(bookingId)
  }
  return failed
}

/** Anexa `confirmation_whatsapp_failed` às consultas agendadas com falha no último envio de confirmação. */
export async function enrichBookingRequestsWithConfirmationStatus(
  bookings: BookingRequest[],
): Promise<BookingRequest[]> {
  if (bookings.length === 0) return bookings

  const scheduled = bookings.filter((b) => b.status === 'scheduled')
  if (scheduled.length === 0) {
    return bookings.map((b) => ({ ...b, confirmation_whatsapp_failed: false }))
  }

  const businessId = scheduled[0].business_id
  const failedIds = await fetchPatientConfirmationFailedBookingIds(
    businessId,
    scheduled.map((b) => b.id),
  )

  return bookings.map((b) => ({
    ...b,
    confirmation_whatsapp_failed:
      b.status === 'scheduled' ? failedIds.has(b.id) : false,
  }))
}
