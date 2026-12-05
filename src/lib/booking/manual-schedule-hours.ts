import type { ScheduleOverrideDTO } from '@/lib/actions/schedule-overrides'
import {
  filterScheduleRowsForCalendarDate,
  pickProfessionalScheduleRowsForScope,
  professionalDayRowsToWorkingRanges,
  timeToMinsFromDbTime,
  type MinuteInterval,
  type ProfessionalScheduleDbRow,
} from '@/lib/booking/slot-generation'
import {
  resolveProfessionalWorkingRangesForDate,
  type ScheduleOverrideRow,
} from '@/lib/scheduling/schedule-overrides'

function overrideDtoToRow(dto: ScheduleOverrideDTO): ScheduleOverrideRow {
  return {
    location_id: dto.location_id,
    start_time: dto.start_time.slice(0, 5),
    end_time: dto.end_time.slice(0, 5),
    segment_index: dto.segment_index,
    break_start: dto.break_start?.slice(0, 5) ?? null,
    break_end: dto.break_end?.slice(0, 5) ?? null,
    blocked_windows: [],
    is_day_block: Boolean(dto.is_day_block),
    only_this_schedule: false,
  }
}

/** Intervalos de trabalho na data (recorrente + temporário), mesma regra de getAvailableSlots. */
export function resolveWorkingRangesForManualBooking(params: {
  selectedDate: string
  selectedLocationId: string
  professionalId: string
  scheduleRows: ProfessionalScheduleDbRow[]
  anchorYmd: string | null
  scheduleOverrides: ScheduleOverrideDTO[]
}): MinuteInterval[] {
  const {
    selectedDate,
    selectedLocationId,
    professionalId,
    scheduleRows,
    anchorYmd,
    scheduleOverrides,
  } = params

  if (!professionalId || !/^\d{4}-\d{2}-\d{2}$/.test(selectedDate.slice(0, 10))) return []

  const dateIso = selectedDate.slice(0, 10)
  const dayOfWeek = new Date(`${dateIso}T00:00:00`).getDay()

  const overrideRows = scheduleOverrides
    .filter(
      (row) =>
        row.professional_id === professionalId &&
        String(row.override_date).slice(0, 10) === dateIso,
    )
    .map(overrideDtoToRow)

  const hasRecurringAtLocation = scheduleRows.some((row) => row.location_id === selectedLocationId)

  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const todayYmd = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
  const hasOverridesAtLocation = scheduleOverrides.some(
    (row) =>
      row.professional_id === professionalId &&
      row.location_id === selectedLocationId &&
      String(row.override_date).slice(0, 10) >= todayYmd &&
      !row.is_day_block,
  )

  const resolved = resolveProfessionalWorkingRangesForDate({
    calendarYmd: dateIso,
    dayOfWeek,
    locationId: selectedLocationId,
    overrideRows,
    allRecurringRows: scheduleRows,
    anchorYmd,
    hasRecurringAtLocation,
    hasOverridesAtLocation,
  })

  if (resolved !== null) return resolved

  const scoped = pickProfessionalScheduleRowsForScope(scheduleRows, selectedLocationId)
  const dayRows = filterScheduleRowsForCalendarDate(scoped, dayOfWeek, dateIso, anchorYmd)
  if (dayRows.length > 0) return professionalDayRowsToWorkingRanges(dayRows)

  return []
}

/** Consulta cabe inteira dentro de algum período livre (respeita pausa). */
export function isAppointmentWithinWorkingRanges(
  timeHHMM: string,
  durationMin: number,
  ranges: MinuteInterval[],
): boolean {
  if (ranges.length === 0) return false
  const start = timeToMinsFromDbTime(timeHHMM)
  const end = start + Math.max(1, durationMin)
  return ranges.some((range) => start >= range.start && end <= range.end)
}

function minsToHm(mins: number): string {
  const h = Math.floor(mins / 60)
  const m = mins % 60
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

export function formatWorkingRangesHint(ranges: MinuteInterval[]): string {
  return ranges.map((range) => `${minsToHm(range.start)}–${minsToHm(range.end)}`).join(', ')
}
