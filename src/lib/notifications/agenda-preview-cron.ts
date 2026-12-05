import 'server-only'

import { createAdminClient } from '@/lib/db-client/admin'
import { sendProfessionalAgendaPreviewNative } from '@/lib/notifications/booking-channel'
import {
  AGENDA_PREVIEW_CRON_WINDOW_MINUTES,
  formatTimeRangesLabel,
  mergeAppointmentIntervals,
} from '@/lib/notifications/agenda-preview-utils'

export type AgendaPreviewCronResult = {
  sent: number
  skipped: number
  errors: number
}

type DueProfessionalRow = {
  professional_id: string
  business_id: string
  target_date: string
}

export async function runSendProfessionalAgendaPreviewCron(opts?: {
  ignoreTimeWindow?: boolean
}): Promise<AgendaPreviewCronResult> {
  const admin = createAdminClient()
  const { data: dueRows, error } = await admin.rpc('get_professionals_due_agenda_preview', {
    p_window_minutes: AGENDA_PREVIEW_CRON_WINDOW_MINUTES,
    p_ignore_time_window: opts?.ignoreTimeWindow ?? false,
  })

  if (error) {
    console.error('[agenda-preview]', error.message)
    return { sent: 0, skipped: 0, errors: 1 }
  }

  let sent = 0
  let skipped = 0
  let errors = 0

  for (const due of (dueRows ?? []) as DueProfessionalRow[]) {
    const professionalId = String(due.professional_id)
    const businessId = String(due.business_id)
    const targetDate = String(due.target_date)

    const [{ data: profRow }, { data: privateRow }, { data: bookings }] = await Promise.all([
      admin
        .from('business_professionals')
        .select('name')
        .eq('id', professionalId)
        .maybeSingle(),
      admin
        .from('business_professional_private')
        .select('phone')
        .eq('professional_id', professionalId)
        .maybeSingle(),
      admin
        .from('booking_requests')
        .select('preferred_time, service_duration_min, location_id')
        .eq('business_id', businessId)
        .eq('professional_id', professionalId)
        .eq('preferred_date', targetDate)
        .eq('status', 'scheduled')
        .not('preferred_time', 'is', null)
        .order('preferred_time', { ascending: true }),
    ])

    const locationIds = [
      ...new Set(
        (bookings ?? [])
          .map((row) => (row.location_id != null ? String(row.location_id) : ''))
          .filter(Boolean),
      ),
    ]
    const lockedLocationIds = new Set<string>()
    if (locationIds.length > 0) {
      const { data: locationRows } = await admin
        .from('business_locations')
        .select('id, booking_notifications_enabled')
        .in('id', locationIds)
      for (const row of locationRows ?? []) {
        if (row.booking_notifications_enabled === false && row.id) {
          lockedLocationIds.add(String(row.id))
        }
      }
    }

    const openBookings = (bookings ?? []).filter((row) => {
      if (row.location_id == null) return true
      return !lockedLocationIds.has(String(row.location_id))
    })

    const appointmentCount = openBookings.length
    if (appointmentCount === 0) {
      skipped += 1
      continue
    }

    const timeRangesLabel = formatTimeRangesLabel(
      mergeAppointmentIntervals(
        openBookings.map((b) => ({
          preferred_time: String(b.preferred_time),
          service_duration_min: b.service_duration_min,
        })),
      ),
    )

    const result = await sendProfessionalAgendaPreviewNative({
      businessId,
      professionalId,
      professionalName: String(profRow?.name ?? 'Profissional'),
      professionalPhone: privateRow?.phone ?? null,
      targetDate,
      appointmentCount,
      timeRangesLabel,
    })

    if (result.error) errors += 1
    else if (result.skipped) skipped += 1
    else sent += 1
  }

  return { sent, skipped, errors }
}
