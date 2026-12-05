/**
 * Dias em que uma unidade tem expediente do profissional
 * (grade recorrente na fase certa, ou atendimento temporário).
 */

import {
  filterScheduleRowsForCalendarDate,
  professionalDayRowsToWorkingRanges,
  professionalHasScheduleOnDate,
  type MinuteInterval,
  type ProfessionalScheduleDbRow,
} from '@/lib/booking/slot-generation'

type OverrideLike = {
  override_date: string
  location_id: string
  is_day_block?: boolean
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

function dayOfWeekFromIso(iso: string): number {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1).getDay()
}

/**
 * Unidades com agenda nesse dia.
 * `locationIds` null considera todas as unidades das linhas; um array limita
 * às unidades destinadas (ex.: secretaria).
 */
export function locationIdsConfiguredOnDate(input: {
  isoDate: string
  scheduleRows: ProfessionalScheduleDbRow[]
  anchorYmd: string | null
  locationIds: string[] | null
  overrides?: OverrideLike[]
}): string[] {
  const iso = input.isoDate.slice(0, 10)
  const allowed = input.locationIds

  const fromOverride = uniqueIds(
    (input.overrides ?? [])
      .filter((row) => String(row.override_date).slice(0, 10) === iso && !row.is_day_block)
      .map((row) => row.location_id)
      .filter((id) => !allowed || allowed.includes(id)),
  )

  const candidates =
    allowed ??
    uniqueIds(
      input.scheduleRows
        .map((row) => row.location_id)
        .filter((id): id is string => Boolean(id)),
    )

  const fromSchedule = candidates.filter((id) =>
    professionalHasScheduleOnDate(input.scheduleRows, id, input.anchorYmd, iso),
  )

  return uniqueIds([...fromOverride, ...fromSchedule])
}

/** Intervalos livres da grade recorrente nas unidades configuradas nesse dia. */
export function configuredWorkingRangesOnDate(input: {
  isoDate: string
  scheduleRows: ProfessionalScheduleDbRow[]
  anchorYmd: string | null
  locationIds: string[] | null
}): MinuteInterval[] {
  const iso = input.isoDate.slice(0, 10)
  const ids = locationIdsConfiguredOnDate({ ...input, overrides: [] })
  const dow = dayOfWeekFromIso(iso)
  const ranges: MinuteInterval[] = []
  for (const id of ids) {
    const scoped = input.scheduleRows.filter((row) => row.location_id === id)
    const dayRows = filterScheduleRowsForCalendarDate(scoped, dow, iso, input.anchorYmd)
    ranges.push(...professionalDayRowsToWorkingRanges(dayRows))
  }
  return ranges
}
