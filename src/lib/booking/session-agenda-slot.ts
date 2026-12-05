import { BOOKING_TIMEZONE } from '@/lib/booking/slot-generation'

/** Data/hora civil BR (YYYY-MM-DD + HH:MM) para registrar na agenda após atendimento sem agendamento. */
export function deriveAgendaSlotFromSessionTimestamps(
  sessionStartedAt: string | null | undefined,
  checkedInAt: string | null | undefined,
  fallbackIso?: string,
): { preferred_date: string; preferred_time: string } | null {
  const iso = sessionStartedAt ?? checkedInAt ?? fallbackIso
  if (!iso) return null

  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null

  const preferred_date = d.toLocaleDateString('en-CA', { timeZone: BOOKING_TIMEZONE })
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: BOOKING_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(d)
  const hour = parts.find((p) => p.type === 'hour')?.value ?? '00'
  const minute = parts.find((p) => p.type === 'minute')?.value ?? '00'

  return { preferred_date, preferred_time: `${hour}:${minute}` }
}

export function applyAgendaSlotIfMissing(
  row: {
    preferred_date: string | null
    session_started_at?: string | null
    checked_in_at?: string | null
  },
  endedAt: string,
  updatePayload: Record<string, unknown>,
): void {
  if (row.preferred_date) return
  const slot = deriveAgendaSlotFromSessionTimestamps(
    row.session_started_at,
    row.checked_in_at,
    endedAt,
  )
  if (!slot) return
  updatePayload.preferred_date = slot.preferred_date
  updatePayload.preferred_time = slot.preferred_time
}
