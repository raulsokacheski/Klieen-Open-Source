/**
 * Rótulos de local no calendário da agenda.
 * Temporário (override do dia) e grade recorrente (onde o profissional já está programado).
 */

import {
  filterScheduleRowsForCalendarDate,
  type ProfessionalScheduleDbRow,
} from '@/lib/booking/slot-generation'

export type DayPlaceKind = 'temporary' | 'programmed'

export type DayPlaceInfo = {
  name: string
  city?: string | null
}

export type DayPlaceLabel = {
  kind: DayPlaceKind
  locationId: string
  text: string
  title: string
}

/** "Local de atendimento, (cidade)". Sem nome e sem cidade, não inventa rótulo. */
export function formatAttendancePlace(info: DayPlaceInfo | undefined): string | null {
  const name = info?.name?.trim() ?? ''
  const city = info?.city?.trim() ?? ''
  if (name && city) return `${name}, (${city})`
  return name || city || null
}

type OverrideLike = {
  override_date: string
  location_id: string
  is_day_block?: boolean
}

function dayOfWeekFromIso(iso: string): number {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1).getDay()
}

function uniqueIds(ids: string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const id of ids) {
    if (!id || seen.has(id)) continue
    seen.add(id)
    out.push(id)
  }
  return out
}

export function dayPlaceLabelsForDate(input: {
  isoDate: string
  overrides: OverrideLike[]
  locationsById: Record<string, DayPlaceInfo>
  scheduleRows: ProfessionalScheduleDbRow[]
  anchorYmd: string | null
  /** Dia fechado na agenda: não afirma que o profissional estará no local da grade. */
  dayClosed?: boolean
  /** Quando informado, só essas unidades entram no rótulo (secretaria). */
  allowedLocationIds?: string[] | null
}): DayPlaceLabel[] {
  const iso = input.isoDate.slice(0, 10)
  const allowed = input.allowedLocationIds ?? null
  const inScope = (locationId: string) => !allowed || allowed.includes(locationId)

  const tempIds = uniqueIds(
    input.overrides
      .filter((row) => String(row.override_date).slice(0, 10) === iso && !row.is_day_block)
      .map((row) => row.location_id)
      .filter(inScope),
  )

  const labels: DayPlaceLabel[] = []
  for (const locationId of tempIds) {
    const place = formatAttendancePlace(input.locationsById[locationId])
    if (!place) continue
    labels.push({
      kind: 'temporary',
      locationId,
      text: `Temp. ${place}`,
      title: `Atendimento temporário: ${place}`,
    })
  }

  if (input.dayClosed || input.scheduleRows.length === 0) return labels

  const dayRows = filterScheduleRowsForCalendarDate(
    allowed
      ? input.scheduleRows.filter((row) => !row.location_id || allowed.includes(row.location_id))
      : input.scheduleRows,
    dayOfWeekFromIso(iso),
    iso,
    input.anchorYmd,
  )
  const programmedIds = uniqueIds(
    dayRows.map((row) => row.location_id).filter((id): id is string => Boolean(id)),
  ).filter((id) => !tempIds.includes(id))

  for (const locationId of programmedIds) {
    const place = formatAttendancePlace(input.locationsById[locationId])
    if (!place) continue
    labels.push({
      kind: 'programmed',
      locationId,
      text: place,
      title: place,
    })
  }

  return labels
}
