export const SCHEDULE_BLOCK_TIME_STEP_MINUTES = 5

const MINUTE_OPTIONS = Array.from(
  { length: 60 / SCHEDULE_BLOCK_TIME_STEP_MINUTES },
  (_, i) => i * SCHEDULE_BLOCK_TIME_STEP_MINUTES,
)

const HOUR_OPTIONS = Array.from({ length: 24 }, (_, i) => i)

export function hmToMinutes(hm: string): number {
  const [h, m] = hm.split(':').map((x) => parseInt(x, 10))
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0)
}

export function minutesToHm(totalMinutes: number): string {
  const clamped = Math.min(23 * 60 + 55, Math.max(0, totalMinutes))
  const snapped = Math.round(clamped / SCHEDULE_BLOCK_TIME_STEP_MINUTES) * SCHEDULE_BLOCK_TIME_STEP_MINUTES
  const h = Math.floor(snapped / 60)
  const m = snapped % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

export function snapHmToStep(hm: string): string {
  return minutesToHm(hmToMinutes(hm))
}

export function isFiveMinuteStep(hm: string): boolean {
  const mins = hmToMinutes(hm)
  return mins % SCHEDULE_BLOCK_TIME_STEP_MINUTES === 0
}

export function isValidScheduleBlockTimeRange(start: string, end: string): boolean {
  if (!isFiveMinuteStep(start) || !isFiveMinuteStep(end)) return false
  return hmToMinutes(start) < hmToMinutes(end)
}

export function endTimeAfterStart(start: string, end: string): string {
  const startM = hmToMinutes(start)
  const endM = hmToMinutes(end)
  if (endM > startM) return snapHmToStep(end)
  return minutesToHm(startM + SCHEDULE_BLOCK_TIME_STEP_MINUTES)
}

export function formatScheduleBlockDuration(start: string, end: string): string | null {
  const diff = hmToMinutes(end) - hmToMinutes(start)
  if (diff <= 0) return null
  const hours = Math.floor(diff / 60)
  const minutes = diff % 60
  if (hours > 0 && minutes > 0) return `${hours}h ${minutes}min`
  if (hours > 0) return `${hours}h`
  return `${minutes} min`
}

export function parseHmParts(hm: string): { hour: number; minute: number } {
  const snapped = snapHmToStep(hm)
  const [h, m] = snapped.split(':').map((x) => parseInt(x, 10))
  return { hour: h, minute: m }
}

export function snapHmToQuarterHour(hm: string): string {
  const mins = hmToMinutes(hm)
  const snapped = Math.round(mins / 15) * 15
  const clamped = Math.min(23 * 60 + 45, Math.max(0, snapped))
  const h = Math.floor(clamped / 60)
  const m = clamped % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

export { HOUR_OPTIONS, MINUTE_OPTIONS }

/** Todas as opções HH:mm do dia em passos de 5 minutos. */
export const FIVE_MINUTE_TIME_OPTIONS: string[] = Array.from(
  { length: (24 * 60) / SCHEDULE_BLOCK_TIME_STEP_MINUTES },
  (_, i) => minutesToHm(i * SCHEDULE_BLOCK_TIME_STEP_MINUTES),
)

export function timeOptionsAfter(minExclusiveHm: string): string[] {
  const min = hmToMinutes(minExclusiveHm)
  return FIVE_MINUTE_TIME_OPTIONS.filter((hm) => hmToMinutes(hm) > min)
}
