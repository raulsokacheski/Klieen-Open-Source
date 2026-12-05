import { formatBookingDatePt } from '@/lib/notifications/booking-date-format'

export const AGENDA_PREVIEW_WEBHOOK_EVENT = 'professional_agenda_preview' as const
export const AGENDA_PREVIEW_CRON_WINDOW_MINUTES = 15

export type AgendaPreviewSettings = {
  agenda_preview_enabled: boolean
}

export type AppointmentBookingInterval = {
  preferred_time: string
  service_duration_min: number | null
}

export type AppointmentTimeBlock = {
  startMinutes: number
  endMinutes: number
}

const DEFAULT_GAP_THRESHOLD_MINUTES = 60
const DEFAULT_SERVICE_DURATION_MIN = 30

export function parseTimeToMinutes(time: string): number {
  const parts = String(time).trim().split(':')
  const h = Number(parts[0] ?? 0)
  const m = Number(parts[1] ?? 0)
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0
  return h * 60 + m
}

export function minutesToTimeLabel(minutes: number): string {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (m === 0) return `${h}h`
  return `${h}h${String(m).padStart(2, '0')}`
}

export function mergeAppointmentIntervals(
  bookings: AppointmentBookingInterval[],
  gapThresholdMinutes = DEFAULT_GAP_THRESHOLD_MINUTES,
): AppointmentTimeBlock[] {
  if (bookings.length === 0) return []

  const intervals = bookings
    .map((b) => {
      const start = parseTimeToMinutes(b.preferred_time)
      const duration = b.service_duration_min ?? DEFAULT_SERVICE_DURATION_MIN
      return { start, end: start + duration }
    })
    .sort((a, b) => a.start - b.start)

  const blocks: AppointmentTimeBlock[] = []
  let current: AppointmentTimeBlock = {
    startMinutes: intervals[0].start,
    endMinutes: intervals[0].end,
  }

  for (let i = 1; i < intervals.length; i++) {
    const iv = intervals[i]
    if (iv.start - current.endMinutes >= gapThresholdMinutes) {
      blocks.push(current)
      current = { startMinutes: iv.start, endMinutes: iv.end }
    } else {
      current.endMinutes = Math.max(current.endMinutes, iv.end)
    }
  }
  blocks.push(current)
  return blocks
}

export function formatTimeRangesLabel(blocks: AppointmentTimeBlock[]): string {
  if (blocks.length === 0) return '—'
  return blocks
    .map((b) => `${minutesToTimeLabel(b.startMinutes)} às ${minutesToTimeLabel(b.endMinutes)}`)
    .join(' e ')
}

export function appointmentCountLabel(count: number): string {
  if (count === 1) return '1 atendimento'
  return `${count} atendimentos`
}

export function formatTargetDateLabel(date: string): string {
  return formatBookingDatePt(date)
}
