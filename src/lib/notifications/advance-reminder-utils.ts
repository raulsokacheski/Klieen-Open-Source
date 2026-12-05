export type AdvanceReminderKind = '24h' | 'near'

export const ADVANCE_REMINDER_NEAR_OPTIONS = [45, 60] as const
export type AdvanceReminderNearMinutes = (typeof ADVANCE_REMINDER_NEAR_OPTIONS)[number]

/** Variação esperada no horário do aviso (intervalo do cron). */
export const ADVANCE_REMINDER_NEAR_VARIATION_MINUTES = 15

const LEGACY_NEAR_MINUTES = [15, 30] as const

export function normalizeAdvanceReminderNearMinutes(
  value: number | null | undefined,
): AdvanceReminderNearMinutes {
  const raw = Number(value ?? 60)
  if (isAdvanceReminderNearMinutes(raw)) return raw
  if ((LEGACY_NEAR_MINUTES as readonly number[]).includes(raw)) return 45
  return 60
}

export type AdvanceReminderSettings = {
  advance_reminders_enabled: boolean
  advance_reminder_near_minutes: AdvanceReminderNearMinutes
  agenda_preview_enabled: boolean
}

export function isAdvanceReminderNearMinutes(value: number): value is AdvanceReminderNearMinutes {
  return (ADVANCE_REMINDER_NEAR_OPTIONS as readonly number[]).includes(value)
}

export function normalizePreferredTimeForFingerprint(t: string | null | undefined): string | null {
  if (t == null || !String(t).trim()) return null
  const s = String(t).trim()
  if (s.length >= 8) return s.slice(0, 8)
  if (s.length >= 5) return `${s.slice(0, 5)}:00`
  return s
}

/** Fingerprint `YYYY-MM-DD|HH:MM:SS` for idempotency columns. */
export function bookingScheduleFingerprint(
  preferredDate: string | null | undefined,
  preferredTime: string | null | undefined,
): string | null {
  const d = String(preferredDate ?? '').trim()
  const t = normalizePreferredTimeForFingerprint(preferredTime)
  if (!d || !t) return null
  return `${d}|${t}`
}

export function minutesBeforeLabel(minutes: number): string {
  if (minutes === 60) return '1 hora'
  return `${minutes} minutos`
}

const BRT_OFFSET = '-03:00'

/** Minutes from now until appointment start (BRT date/time from booking row). */
export function minutesUntilAppointmentBrt(
  preferredDate: string | null | undefined,
  preferredTime: string | null | undefined,
): number | null {
  const d = String(preferredDate ?? '').trim()
  const t = normalizePreferredTimeForFingerprint(preferredTime)
  if (!d || !t) return null
  const hm = t.slice(0, 5)
  const apptMs = new Date(`${d}T${hm}:00${BRT_OFFSET}`).getTime()
  if (Number.isNaN(apptMs)) return null
  const diffMs = apptMs - Date.now()
  if (diffMs <= 0) return null
  return Math.max(1, Math.round(diffMs / 60_000))
}

export type AdvanceReminderTemplateEvent = 'booking_reminder_24h' | 'booking_reminder_near'

export function advanceReminderWebhookEvent(kind: AdvanceReminderKind): AdvanceReminderTemplateEvent {
  return kind === '24h' ? 'booking_reminder_24h' : 'booking_reminder_near'
}
