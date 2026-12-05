const STEP_MINUTES = 15

const DEFAULT_WINDOWS = [1, 2, 3, 4, 5].map((day) => ({
  day_of_week: day,
  start_time: '08:00',
  end_time: '18:00',
}))

export type ScheduleWindow = {
  day_of_week: number
  start_time: string
  end_time: string
}

export type BusyInterval = {
  start: string
  durationMin: number
}

export function weekdayFromIsoDate(iso: string): number | null {
  if (!validIsoDate(iso)) return null
  const [year, month, day] = iso.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay()
}

export function validIsoDate(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false
  const [year, month, day] = iso.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

export function validQuarterHour(value: string): boolean {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value)
  if (!match) return false
  return Number(match[2]) % STEP_MINUTES === 0
}

export function saoPauloNow(now = new Date()): { date: string; minutes: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now)
  const read = (type: string) => parts.find((part) => part.type === type)?.value ?? ''
  const hour = read('hour') === '24' ? '00' : read('hour')
  return {
    date: `${read('year')}-${read('month')}-${read('day')}`,
    minutes: Number(hour) * 60 + Number(read('minute')),
  }
}

export function buildOpenSlots(input: {
  date: string
  durationMin: number
  windows: ScheduleWindow[]
  busy: BusyInterval[]
  now: { date: string; minutes: number }
}): string[] {
  const weekday = weekdayFromIsoDate(input.date)
  if (weekday === null || input.durationMin <= 0) return []
  if (input.date < input.now.date) return []

  const windows = input.windows.length > 0 ? input.windows : DEFAULT_WINDOWS
  const slots: string[] = []
  for (const window of windows) {
    if (window.day_of_week !== weekday) continue
    const start = toMinutes(window.start_time)
    const end = toMinutes(window.end_time)
    if (start === null || end === null || end <= start) continue
    for (let cursor = start; cursor + input.durationMin <= end; cursor += STEP_MINUTES) {
      if (input.date === input.now.date && cursor <= input.now.minutes) continue
      const blocked = input.busy.some((interval) => {
        const busyStart = toMinutes(interval.start)
        if (busyStart === null) return false
        return cursor < busyStart + interval.durationMin && busyStart < cursor + input.durationMin
      })
      if (!blocked) slots.push(formatMinutes(cursor))
    }
  }
  return slots
}

function toMinutes(value: string): number | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value.slice(0, 5))
  if (!match) return null
  return Number(match[1]) * 60 + Number(match[2])
}

function formatMinutes(total: number): string {
  const hour = Math.floor(total / 60).toString().padStart(2, '0')
  const minute = (total % 60).toString().padStart(2, '0')
  return `${hour}:${minute}`
}
