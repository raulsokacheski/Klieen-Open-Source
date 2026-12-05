/**
 * Resolução de horários quando há atendimento temporário por data.
 */

import {
  filterScheduleRowsForCalendarDate,
  professionalDayRowsToWorkingRanges,
  timeToMinsFromDbTime,
  type MinuteInterval,
  type ProfessionalScheduleDbRow,
} from '@/lib/booking/slot-generation'

export type BlockedWindow = {
  start_time: string
  end_time: string
  label?: string | null
}

export type ScheduleOverrideRow = {
  location_id: string
  start_time: string
  end_time: string
  segment_index: number
  break_start?: string | null
  break_end?: string | null
  blocked_windows?: BlockedWindow[]
  is_day_block?: boolean
  /** Suspende recorrente no restante do dia/unidades; só vale o temporário. */
  only_this_schedule?: boolean
}

function sortRanges(ranges: MinuteInterval[]): MinuteInterval[] {
  return [...ranges].sort((a, b) => a.start - b.start || a.end - b.end)
}

/** Une intervalos adjacentes ou sobrepostos. */
export function normalizeMinuteIntervals(ranges: MinuteInterval[]): MinuteInterval[] {
  const sorted = sortRanges(ranges).filter(r => r.end > r.start)
  if (sorted.length === 0) return []
  const out: MinuteInterval[] = [{ ...sorted[0]! }]
  for (let i = 1; i < sorted.length; i++) {
    const cur = sorted[i]!
    const last = out[out.length - 1]!
    if (cur.start <= last.end) {
      last.end = Math.max(last.end, cur.end)
    } else {
      out.push({ ...cur })
    }
  }
  return out
}

/** Remove trechos de `base` cobertos por `remove` (intervalos em minutos). */
export function subtractMinuteIntervals(base: MinuteInterval[], remove: MinuteInterval[]): MinuteInterval[] {
  let result = sortRanges(base)
  for (const r of sortRanges(remove)) {
    const next: MinuteInterval[] = []
    for (const b of result) {
      if (r.end <= b.start || r.start >= b.end) {
        next.push(b)
        continue
      }
      if (r.start > b.start) next.push({ start: b.start, end: r.start })
      if (r.end < b.end) next.push({ start: r.end, end: b.end })
    }
    result = next
  }
  return normalizeMinuteIntervals(result)
}

/**
 * Override prevalece no overlap; trechos recorrentes fora do envelope do override permanecem.
 * Usa ocupação (entrada–saída, incluindo pausa) para subtrair, e horários livres do override para slots.
 */
export function mergeOverrideWithRecurring(
  overrideWorkingRanges: MinuteInterval[],
  overrideOccupationRanges: MinuteInterval[],
  recurringRanges: MinuteInterval[],
): MinuteInterval[] {
  const remaining = subtractMinuteIntervals(recurringRanges, overrideOccupationRanges)
  return normalizeMinuteIntervals([...overrideWorkingRanges, ...remaining])
}

function blockedWindowsToMinuteIntervals(windows: BlockedWindow[] | undefined): MinuteInterval[] {
  if (!windows?.length) return []
  const out: MinuteInterval[] = []
  for (const w of windows) {
    const start = timeToMinsFromDbTime(w.start_time)
    const end = timeToMinsFromDbTime(w.end_time)
    if (end > start) out.push({ start, end })
  }
  return normalizeMinuteIntervals(out)
}

export function overrideRowsToWorkingRanges(rows: ScheduleOverrideRow[]): MinuteInterval[] {
  const workRows = rows.filter(r => !r.is_day_block)
  let ranges = professionalDayRowsToWorkingRanges(
    workRows.map(r => ({
      segment_index: r.segment_index,
      start_time: r.start_time,
      end_time: r.end_time,
      break_start: r.break_start,
      break_end: r.break_end,
    })),
  )
  for (const row of workRows) {
    const blocks = blockedWindowsToMinuteIntervals(row.blocked_windows)
    if (blocks.length > 0) {
      ranges = subtractMinuteIntervals(ranges, blocks)
    }
  }
  return ranges
}

/** Envelope entrada–saída do segmento (inclui pausa) — usado para bloqueio cross-unidade e mesclagem. */
export function overrideRowsToOccupationRanges(rows: ScheduleOverrideRow[]): MinuteInterval[] {
  const workRows = rows.filter(r => !r.is_day_block)
  const sorted = [...workRows].sort((a, b) => a.segment_index - b.segment_index)
  const out: MinuteInterval[] = []
  for (const row of sorted) {
    const start = timeToMinsFromDbTime(row.start_time)
    const end = timeToMinsFromDbTime(row.end_time)
    if (end > start) out.push({ start, end })
  }
  return normalizeMinuteIntervals(out)
}

export type ResolveWorkingRangesParams = {
  calendarYmd: string
  dayOfWeek: number
  locationId: string | null
  overrideRows: ScheduleOverrideRow[]
  allRecurringRows: ProfessionalScheduleDbRow[]
  anchorYmd: string | null
  /** Profissional tem agenda recorrente específica nesta unidade. */
  hasRecurringAtLocation?: boolean
  /** Profissional tem ao menos um override futuro nesta unidade (qualquer data). */
  hasOverridesAtLocation?: boolean
}

/**
 * Retorna intervalos de trabalho para a data.
 * - Sem overrides na data: null (caller usa fluxo legado), exceto unidade só-temporário → [].
 * - Com overrides: aplica regras cross-unidade e mesclagem parcial.
 */
export function resolveProfessionalWorkingRangesForDate(
  params: ResolveWorkingRangesParams,
): MinuteInterval[] | null {
  const {
    calendarYmd,
    dayOfWeek,
    locationId,
    overrideRows,
    allRecurringRows,
    anchorYmd,
    hasRecurringAtLocation = false,
    hasOverridesAtLocation = false,
  } = params

  if (overrideRows.length === 0) {
    if (locationId && hasOverridesAtLocation && !hasRecurringAtLocation) {
      return []
    }
    return null
  }

  const workOverrideRows = overrideRows.filter(r => !r.is_day_block)
  const hasDayBlock = overrideRows.some(r => r.is_day_block)
  const hasExclusiveSchedule = workOverrideRows.some(r => r.only_this_schedule)

  if (workOverrideRows.length === 0 && hasDayBlock) {
    return []
  }

  if (!locationId) {
    const allOverrideRanges = overrideRowsToWorkingRanges(workOverrideRows)
    return normalizeMinuteIntervals(allOverrideRanges)
  }

  const overridesAtLocation = workOverrideRows.filter(r => r.location_id === locationId)
  const overridesElsewhere = workOverrideRows.filter(r => r.location_id !== locationId)
  const overrideLocationIds = new Set(workOverrideRows.map(r => r.location_id))

  const scopedRecurring = allRecurringRows.filter(
    r => r.location_id === locationId || r.location_id == null,
  )
  const locationSpecific = scopedRecurring.filter(r => r.location_id === locationId)
  const recurringSource =
    locationSpecific.length > 0
      ? locationSpecific
      : scopedRecurring.filter(r => r.location_id == null)

  const recurringDayRows = filterScheduleRowsForCalendarDate(
    recurringSource,
    dayOfWeek,
    calendarYmd,
    anchorYmd,
  )
  let recurringRanges = professionalDayRowsToWorkingRanges(recurringDayRows)

  if (hasDayBlock || hasExclusiveSchedule) {
    recurringRanges = []
  }

  /** Temporário exclusivo ou em outra unidade. */
  if (overridesAtLocation.length === 0) {
    if (overrideLocationIds.size === 0) return null
    if (hasExclusiveSchedule) return []
    if (recurringRanges.length === 0) return []
    const busyElsewhere = overrideRowsToOccupationRanges(overridesElsewhere)
    if (busyElsewhere.length === 0) return normalizeMinuteIntervals(recurringRanges)
    return subtractMinuteIntervals(recurringRanges, busyElsewhere)
  }

  const overrideWorkingRanges = overrideRowsToWorkingRanges(overridesAtLocation)

  if (overridesAtLocation.some(r => r.only_this_schedule) || hasExclusiveSchedule) {
    return normalizeMinuteIntervals(overrideWorkingRanges)
  }

  const overrideOccupationRanges = overrideRowsToOccupationRanges(overridesAtLocation)

  if (recurringRanges.length === 0) return normalizeMinuteIntervals(overrideWorkingRanges)
  return mergeOverrideWithRecurring(overrideWorkingRanges, overrideOccupationRanges, recurringRanges)
}

export function mapDbRowsToScheduleOverrideRows(
  data: unknown[] | null | undefined,
): ScheduleOverrideRow[] {
  return ((data ?? []) as Array<{
    location_id: string
    start_time: unknown
    end_time: unknown
    segment_index: number
    break_start: unknown
    break_end: unknown
    blocked_windows?: unknown
    is_day_block?: boolean
    only_this_schedule?: boolean
  }>).map(row => ({
    location_id: String(row.location_id),
    start_time: String(row.start_time ?? '').slice(0, 5),
    end_time: String(row.end_time ?? '').slice(0, 5),
    segment_index: Number(row.segment_index ?? 0),
    break_start: row.break_start != null ? String(row.break_start).slice(0, 5) : null,
    break_end: row.break_end != null ? String(row.break_end).slice(0, 5) : null,
    blocked_windows: Array.isArray(row.blocked_windows)
      ? (row.blocked_windows as Array<{ start_time?: unknown; end_time?: unknown; label?: unknown }>).map(
          b => ({
            start_time: String(b.start_time ?? '').slice(0, 5),
            end_time: String(b.end_time ?? '').slice(0, 5),
            label: typeof b.label === 'string' ? b.label : null,
          }),
        )
      : [],
    is_day_block: Boolean(row.is_day_block),
    only_this_schedule: Boolean(row.only_this_schedule),
  }))
}
