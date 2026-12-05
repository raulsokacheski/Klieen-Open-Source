import {
  pickProfessionalScheduleRowsForScope,
  professionalHasScheduleOnDate,
  type ProfessionalScheduleDbRow,
} from '@/lib/booking/slot-generation'

export type ProfessionalRotationContext = {
  rows: ProfessionalScheduleDbRow[]
  anchorYmd: string | null
  locationId?: string | null
}

export function todayIsoLocal(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function passesRotationCheck(
  iso: string,
  rotation: ProfessionalRotationContext | undefined,
): boolean {
  if (!rotation || rotation.rows.length === 0) return true

  const [y, m, day] = iso.split('-').map(Number)
  const dayOfWeek = new Date(y, m - 1, day).getDay()
  const scoped = pickProfessionalScheduleRowsForScope(rotation.rows, rotation.locationId)
  const dayRows = scoped.filter(r => r.day_of_week === dayOfWeek)
  if (dayRows.length === 0) return true

  const hasRotating = dayRows.some(r => Number(r.fortnight_phase ?? -1) >= 0)
  if (!hasRotating) return true

  return professionalHasScheduleOnDate(
    rotation.rows,
    rotation.locationId ?? null,
    rotation.anchorYmd,
    iso,
  )
}

/** Dia em que o cliente pode escolher agendar (não passado, não fechado, não feriado). */
export function isSelectableBookingDay(
  iso: string,
  closedWeekdays: number[],
  closedDateStrs: Set<string>,
  overrideDateStrs?: Set<string>,
  overrideOnlyMode?: boolean,
  rotation?: ProfessionalRotationContext,
): boolean {
  const [y, m, day] = iso.split('-').map(Number)
  const d = new Date(y, m - 1, day)
  d.setHours(0, 0, 0, 0)
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  if (d < today) return false
  if (closedDateStrs.has(iso)) return false
  if (overrideOnlyMode) {
    return overrideDateStrs?.has(iso) ?? false
  }
  if (overrideDateStrs?.has(iso)) return true
  if (closedWeekdays.includes(d.getDay())) return false
  if (!passesRotationCheck(iso, rotation)) return false
  return true
}

export function firstOpenBookingDate(
  closedWeekdays: number[],
  closedDatesSet: Set<string>,
  overrideDatesSet?: Set<string>,
  overrideOnlyMode?: boolean,
  rotation?: ProfessionalRotationContext,
): string {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  for (let i = 0; i < 60; i++) {
    const d = new Date(today)
    d.setDate(today.getDate() + i)
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    if (
      isSelectableBookingDay(
        iso,
        closedWeekdays,
        closedDatesSet,
        overrideDatesSet,
        overrideOnlyMode,
        rotation,
      )
    ) {
      return iso
    }
  }
  return todayIsoLocal()
}

/** Próxima data selecionável estritamente depois de `afterIso` (ex.: rotação quinzenal). */
export function nextSelectableBookingDateAfter(
  afterIso: string,
  closedWeekdays: number[],
  closedDatesSet: Set<string>,
  overrideDatesSet?: Set<string>,
  overrideOnlyMode?: boolean,
  rotation?: ProfessionalRotationContext,
  horizonDays = 90,
): string | null {
  const [y, m, day] = afterIso.split('-').map(Number)
  const cursor = new Date(y, m - 1, day)
  cursor.setHours(0, 0, 0, 0)

  for (let i = 1; i <= horizonDays; i++) {
    const d = new Date(cursor)
    d.setDate(cursor.getDate() + i)
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    if (
      isSelectableBookingDay(
        iso,
        closedWeekdays,
        closedDatesSet,
        overrideDatesSet,
        overrideOnlyMode,
        rotation,
      )
    ) {
      return iso
    }
  }
  return null
}

/** Data selecionável imediatamente anterior a `beforeIso`, sem ir antes de hoje. */
export function previousSelectableBookingDateBefore(
  beforeIso: string,
  closedWeekdays: number[],
  closedDatesSet: Set<string>,
  overrideDatesSet?: Set<string>,
  overrideOnlyMode?: boolean,
  rotation?: ProfessionalRotationContext,
  horizonDays = 90,
): string | null {
  const [y, m, day] = beforeIso.split('-').map(Number)
  const cursor = new Date(y, m - 1, day)
  cursor.setHours(0, 0, 0, 0)
  const today = new Date()
  today.setHours(0, 0, 0, 0)

  for (let i = 1; i <= horizonDays; i++) {
    const d = new Date(cursor)
    d.setDate(cursor.getDate() - i)
    if (d < today) return null
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    if (
      isSelectableBookingDay(
        iso,
        closedWeekdays,
        closedDatesSet,
        overrideDatesSet,
        overrideOnlyMode,
        rotation,
      )
    ) {
      return iso
    }
  }
  return null
}

export function pickBookingDate(
  preferred: string | undefined,
  closedWeekdays: number[],
  closedDatesSet: Set<string>,
  overrideDatesSet?: Set<string>,
  overrideOnlyMode?: boolean,
  rotation?: ProfessionalRotationContext,
): string {
  if (
    preferred &&
    isSelectableBookingDay(
      preferred,
      closedWeekdays,
      closedDatesSet,
      overrideDatesSet,
      overrideOnlyMode,
      rotation,
    )
  ) {
    return preferred
  }
  return firstOpenBookingDate(
    closedWeekdays,
    closedDatesSet,
    overrideDatesSet,
    overrideOnlyMode,
    rotation,
  )
}

export function listSelectableBookingDays(input: {
  closedWeekdays: number[]
  closedDates?: Set<string>
  overrideDates?: string[]
  overrideOnlyMode?: boolean
  horizonDays?: number
  maxResults?: number
  rotation?: ProfessionalRotationContext
}): string[] {
  const closedDatesSet = input.closedDates ?? new Set<string>()
  const overrideSet = new Set(input.overrideDates ?? [])
  const horizon = input.horizonDays ?? 90
  const maxResults = input.maxResults ?? 60
  const out: string[] = []

  const today = new Date()
  today.setHours(0, 0, 0, 0)

  for (let i = 0; i < horizon && out.length < maxResults; i++) {
    const d = new Date(today)
    d.setDate(today.getDate() + i)
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
    if (
      isSelectableBookingDay(
        iso,
        input.closedWeekdays,
        closedDatesSet,
        overrideSet,
        input.overrideOnlyMode,
        input.rotation,
      )
    ) {
      out.push(iso)
    }
  }

  return out
}

export function formatCampaignDateOptionLabel(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  const date = new Date(y, m - 1, d)
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  date.setHours(0, 0, 0, 0)
  const diff = (date.getTime() - today.getTime()) / 86_400_000
  const weekday = date.toLocaleDateString('pt-BR', { weekday: 'long' })
  const capitalizedWeekday = weekday.charAt(0).toUpperCase() + weekday.slice(1)
  const short = date.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })

  if (diff === 0) return `Hoje — ${short} (${capitalizedWeekday})`
  if (diff === 1) return `Amanhã — ${short} (${capitalizedWeekday})`
  return `${short} (${capitalizedWeekday})`
}
