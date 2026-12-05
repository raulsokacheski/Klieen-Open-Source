/**
 * Geração de slots (grade em minutos) a partir de períodos de trabalho e bloqueios.
 * Usado pelo fluxo de agendamento web e API mobile.
 */

import { rowAppliesOnDate, coerceScheduleCycleWeeksFromRow } from '@/lib/scheduling/fortnight'

export const BOOKING_TIMEZONE = 'America/Sao_Paulo'

export type MinuteInterval = { start: number; end: number }

export type ProfessionalScheduleSegmentRow = {
  start_time: string
  end_time: string
  segment_index: number
  break_start?: string | null
  break_end?: string | null
}

/** Linha completa como retornada pelo Supabase (filtro por escopo no app). */
export type ProfessionalScheduleDbRow = ProfessionalScheduleSegmentRow & {
  day_of_week: number
  location_id: string | null
  /** -1 semanal; 0..3 fase rotativa (âncora em business_professionals). */
  fortnight_phase?: number | null
  schedule_cycle_weeks?: number | null
}

/** Mantém só linhas do weekday que se aplicam à data civil (quinzenal). */
export function filterScheduleRowsForCalendarDate(
  rows: ProfessionalScheduleDbRow[],
  dayOfWeek: number,
  calendarYmd: string,
  anchorYmd: string | null,
): ProfessionalScheduleDbRow[] {
  return rows.filter(r => {
    if (r.day_of_week !== dayOfWeek) return false
    const phase = Number(r.fortnight_phase ?? -1)
    const cycleWeeks = coerceScheduleCycleWeeksFromRow(r.schedule_cycle_weeks, phase)
    return rowAppliesOnDate(phase, anchorYmd, calendarYmd, cycleWeeks)
  })
}

function dayOfWeekFromYmd(calendarYmd: string): number {
  const [y, m, day] = calendarYmd.split('-').map(Number)
  return new Date(y, m - 1, day).getDay()
}

/** True se o profissional tem ao menos uma linha de agenda aplicável na data (mesma regra de getAvailableSlots). */
export function professionalHasScheduleOnDate(
  rows: ProfessionalScheduleDbRow[],
  locationId: string | null | undefined,
  anchorYmd: string | null,
  calendarYmd: string,
): boolean {
  const scoped = pickProfessionalScheduleRowsForScope(rows, locationId)
  if (scoped.length === 0) return false
  const dayOfWeek = dayOfWeekFromYmd(calendarYmd)
  return filterScheduleRowsForCalendarDate(scoped, dayOfWeek, calendarYmd, anchorYmd).length > 0
}

/** Prioriza horários da unidade quando existem; caso contrário usa o escopo global (location_id nulo). */
export function pickProfessionalScheduleRowsForScope(
  rows: ProfessionalScheduleDbRow[],
  locationId: string | undefined | null,
): ProfessionalScheduleDbRow[] {
  if (rows.length === 0) return []
  if (locationId) {
    const atLocation = rows.filter((r) => r.location_id === locationId)
    if (atLocation.length > 0) return atLocation
  }
  return rows.filter((r) => r.location_id == null)
}

export function timeToMinsFromDbTime(t: string | unknown): number {
  const s = String(t ?? '').slice(0, 8)
  const [h, m] = s.split(':').map(Number)
  return (Number.isFinite(h) ? h! : 0) * 60 + (Number.isFinite(m) ? m! : 0)
}

/** Data civil YYYY-MM-DD no fuso do agendamento (Brasil). */
export function calendarYmdInBookingTz(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: BOOKING_TIMEZONE }).format(now)
}

/** Minutos desde meia-noite no fuso do agendamento. */
export function currentMinutesInBookingTz(now: Date = new Date()): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: BOOKING_TIMEZONE,
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(now)
  const hour = Number(parts.find((p) => p.type === 'hour')?.value ?? 0)
  const minute = Number(parts.find((p) => p.type === 'minute')?.value ?? 0)
  return hour * 60 + minute
}

/**
 * Início mínimo (em minutos) para slots em `dateYmd`.
 * No dia atual, oculta horários já passados (arredondados para cima na grade do serviço).
 */
export function minSlotStartMinsForDate(
  dateYmd: string,
  durationMin: number,
  now: Date = new Date(),
): number {
  if (dateYmd !== calendarYmdInBookingTz(now)) return 0
  const nowMins = currentMinutesInBookingTz(now)
  const grid = Math.max(1, durationMin)
  return Math.ceil(nowMins / grid) * grid
}

export function isSlotStartInPastForDate(
  dateYmd: string,
  timeHHMM: string,
  durationMin: number,
  now: Date = new Date(),
): boolean {
  return timeToMinsFromDbTime(timeHHMM) < minSlotStartMinsForDate(dateYmd, durationMin, now)
}

/** Converte linhas de um mesmo dia (vários segmentos) em intervalos livres para atendimento,
 *  respeitando pausa (almoço) dentro de cada segmento quando definida. */
export function professionalDayRowsToWorkingRanges(rows: ProfessionalScheduleSegmentRow[]): MinuteInterval[] {
  const sorted = [...rows].sort((a, b) => a.segment_index - b.segment_index)
  const out: MinuteInterval[] = []
  for (const row of sorted) {
    const s = timeToMinsFromDbTime(row.start_time)
    const e = timeToMinsFromDbTime(row.end_time)
    if (e <= s) continue
    const bS =
      row.break_start != null && String(row.break_start).length > 0
        ? timeToMinsFromDbTime(row.break_start)
        : null
    const bE =
      row.break_end != null && String(row.break_end).length > 0 ? timeToMinsFromDbTime(row.break_end) : null
    if (bS != null && bE != null && bE > bS) {
      if (bS > s) out.push({ start: s, end: Math.min(bS, e) })
      if (bE < e) out.push({ start: Math.max(bE, s), end: e })
    } else {
      out.push({ start: s, end: e })
    }
  }
  return out.filter((r) => r.end > r.start)
}

/**
 * Períodos a partir de `business_working_days`.
 * Sem linha no banco (conta nova) ou dia fechado → nenhum slot.
 * Não inventa 08:00–18:00 quando o horário nunca foi configurado.
 */
export function workingRangesFromBusinessWorkingDay(
  wd: { is_open: boolean; open_time?: string | null; close_time?: string | null } | null,
): MinuteInterval[] {
  if (!wd || !wd.is_open) return []
  const openMins = wd.open_time ? timeToMinsFromDbTime(wd.open_time) : 8 * 60
  const closeMins = wd.close_time ? timeToMinsFromDbTime(wd.close_time) : 18 * 60
  if (closeMins <= openMins) return []
  return [{ start: openMins, end: closeMins }]
}

export function generateSlotsInRanges(
  workingRanges: MinuteInterval[],
  breakIntervals: MinuteInterval[],
  bookedIntervals: MinuteInterval[],
  durationMin: number,
  minMins: number,
  /** One-off blocked ranges on a specific calendar date (e.g. reunión, manutenção). */
  scheduleBlockIntervals: MinuteInterval[] = [],
): string[] {
  const forbiddenIntervals = [...breakIntervals, ...scheduleBlockIntervals]
  const slots: string[] = []
  for (const { start: openMins, end: closeMins } of workingRanges) {
    let cur = openMins
    while (cur + durationMin <= closeMins) {
      if (cur >= minMins) {
        const slotEnd = cur + durationMin
        const isBooked = bookedIntervals.some((b) => cur < b.end && b.start < slotEnd)
        const isForbidden = forbiddenIntervals.some((b) => cur < b.end && b.start < slotEnd)
        if (!isBooked && !isForbidden) {
          slots.push(
            `${String(Math.floor(cur / 60)).padStart(2, '0')}:${String(cur % 60).padStart(2, '0')}`,
          )
        }
      }
      cur += durationMin
    }
  }
  return slots
}
