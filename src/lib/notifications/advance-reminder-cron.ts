import 'server-only'

import { createAdminClient } from '@/lib/db-client/admin'
import { buildReminderPayloadFromBookingRow } from '@/lib/actions/booking-request'
import { sendAdvanceBookingReminderNative } from '@/lib/notifications/booking-channel'
import {
  advanceReminderWebhookEvent,
  type AdvanceReminderKind,
} from '@/lib/notifications/advance-reminder-utils'

const BOOKING_ROW_SELECT =
  'id, business_id, user_id, patient_name, patient_phone, preferred_date, preferred_time, service_id, service_name, service_duration_min, location_id, location_name, professional_id, professional_name, notes, patient_convenio, status'

export type AdvanceReminderCronResult = {
  sent_24h: number
  sent_near: number
  skipped: number
  errors: number
}

const CRON_WINDOW_MINUTES = 15

async function processKind(kind: AdvanceReminderKind): Promise<{
  sent: number
  skipped: number
  errors: number
}> {
  const admin = createAdminClient()
  const { data: dueRows, error } = await admin.rpc('get_bookings_due_advance_reminder', {
    p_kind: kind,
    p_window_minutes: CRON_WINDOW_MINUTES,
  })

  if (error) {
    console.error(`[advance-reminders/${kind}]`, error.message)
    return { sent: 0, skipped: 0, errors: 1 }
  }

  let sent = 0
  let skipped = 0
  let errors = 0

  for (const due of dueRows ?? []) {
    const bookingRequestId = String((due as { booking_request_id: string }).booking_request_id)
    const businessId = String((due as { business_id: string }).business_id)
    const nearMinutes = Number((due as { near_minutes?: number }).near_minutes ?? 60)

    const { data: row, error: rowErr } = await admin
      .from('booking_requests')
      .select(BOOKING_ROW_SELECT)
      .eq('id', bookingRequestId)
      .maybeSingle()

    if (rowErr || !row) {
      errors += 1
      continue
    }

    const webhookEvent = advanceReminderWebhookEvent(kind)
    const payload = await buildReminderPayloadFromBookingRow(
      row as Record<string, unknown>,
      webhookEvent,
    )

    const result = await sendAdvanceBookingReminderNative({
      businessId,
      bookingRequestId,
      kind,
      templateVarsPayload: payload,
      nearMinutes,
    })

    if (result.error) errors += 1
    else if (result.skipped) skipped += 1
    else sent += 1
  }

  return { sent, skipped, errors }
}

export async function runSendAdvanceRemindersCron(): Promise<AdvanceReminderCronResult> {
  const r24 = await processKind('24h')
  const rNear = await processKind('near')

  return {
    sent_24h: r24.sent,
    sent_near: rNear.sent,
    skipped: r24.skipped + rNear.skipped,
    errors: r24.errors + rNear.errors,
  }
}
