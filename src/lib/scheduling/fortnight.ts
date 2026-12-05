/**
 * Alternância por semana civil (quinzenal mod 2, mensal mod 4).
 * Usa apenas strings YYYY-MM-DD e meio-dia UTC/local para evitar DST ao contar dias.
 */

const YMD = /^\d{4}-\d{2}-\d{2}$/

export type ScheduleCycleWeeks = 1 | 2 | 3 | 4
export type SchedulePhase = -1 | 0 | 1 | 2 | 3

export const CYCLE_PHASE_LABELS = ['A', 'B', 'C', 'D'] as const

function parseUtcNoon(ymd: string): Date {
  return new Date(`${ymd}T12:00:00.000Z`)
}

/** Dias inteiros entre duas datas (anchor → target); pode ser negativo se target < anchor. */
export function diffCalendarDaysUtc(anchorYmd: string, targetYmd: string): number {
  if (!YMD.test(anchorYmd) || !YMD.test(targetYmd)) return 0
  const a = parseUtcNoon(anchorYmd).getTime()
  const b = parseUtcNoon(targetYmd).getTime()
  return Math.round((b - a) / 86_400_000)
}

function modPositive(n: number, m: number): number {
  return ((n % m) + m) % m
}

/** Índice 0..(cycleWeeks-1) da semana civil desde a âncora. */
export function getCycleWeekIndex(
  anchorYmd: string,
  calendarYmd: string,
  cycleWeeks: ScheduleCycleWeeks,
): number {
  if (cycleWeeks <= 1) return 0
  const d = diffCalendarDaysUtc(anchorYmd, calendarYmd)
  const week = Math.floor(d / 7)
  return modPositive(week, cycleWeeks)
}

/** @deprecated Use getCycleWeekIndex com cycleWeeks=2 */
export function getFortnightWeekIndex(anchorYmd: string, calendarYmd: string): 0 | 1 {
  return getCycleWeekIndex(anchorYmd, calendarYmd, 2) as 0 | 1
}

/**
 * Próxima data (calendário local) que cai no `dayOfWeek` (0=dom … 6=sáb),
 * contando a partir de hoje inclusive. Meio-dia local evita borda de DST.
 */
export function nextOccurrenceWeekdayYmdLocal(dayOfWeek: number): string {
  return nthOccurrenceWeekdayYmdLocal(dayOfWeek, 1)
}

/** n-ésima ocorrência consecutiva do weekday (1 = próxima a partir de hoje). */
export function nthOccurrenceWeekdayYmdLocal(dayOfWeek: number, n: number): string {
  if (n < 1) return ''
  const start = new Date()
  start.setHours(12, 0, 0, 0)
  let found = 0
  for (let i = 0; i < 8 + (n - 1) * 7; i++) {
    const t = new Date(start)
    t.setDate(start.getDate() + i)
    if (t.getDay() === dayOfWeek) {
      found++
      if (found === n) {
        const y = t.getFullYear()
        const m = String(t.getMonth() + 1).padStart(2, '0')
        const day = String(t.getDate()).padStart(2, '0')
        return `${y}-${m}-${day}`
      }
    }
  }
  return ''
}

/** Soma dias civis a YYYY-MM-DD (meio-dia local, evita borda de DST). */
export function addCalendarDaysYmdLocal(ymd: string, days: number): string {
  if (!YMD.test(ymd)) return ''
  const d = new Date(`${ymd}T12:00:00`)
  d.setDate(d.getDate() + days)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/** Segunda ocorrência consecutiva do weekday (primeira + 7 dias). */
export function secondOccurrenceWeekdayYmdLocal(dayOfWeek: number): string {
  return nthOccurrenceWeekdayYmdLocal(dayOfWeek, 2)
}

export function cyclePhaseLabel(phase: number): string {
  if (phase >= 0 && phase < CYCLE_PHASE_LABELS.length) return CYCLE_PHASE_LABELS[phase]!
  return '?'
}

export function scheduleCycleModeLabel(cycleWeeks: ScheduleCycleWeeks): string {
  if (cycleWeeks === 4) return 'Mensal'
  if (cycleWeeks === 3) return '3 semanas'
  if (cycleWeeks === 2) return 'Quinzenal'
  return 'Semanal'
}

/** Fases disponíveis para o tamanho do ciclo (0 = A, 1 = B, …). */
export function cyclePhasesForWeeks(cycleWeeks: ScheduleCycleWeeks): Array<0 | 1 | 2 | 3> {
  if (cycleWeeks <= 1) return []
  const count = Math.min(cycleWeeks, 4)
  return Array.from({ length: count }, (_, i) => i as 0 | 1 | 2 | 3)
}

/** Primeira fase do ciclo que não conflita com outras unidades (fallback: primeira do ciclo). */
export function pickNonConflictingSchedulePhase(
  cycleWeeks: ScheduleCycleWeeks,
  phaseConflicts: (phase: SchedulePhase) => boolean,
): SchedulePhase {
  const candidates = cyclePhasesForWeeks(cycleWeeks)
  for (const phase of candidates) {
    if (!phaseConflicts(phase)) return phase
  }
  return candidates[0] ?? 0
}

/**
 * Data de referência exibida por fase a partir da âncora persistida.
 * Fase A = âncora; B/C/D = +7/+14/+21 dias civis.
 */
export function cyclePhaseReferenceYmdFromAnchor(
  anchorYmd: string,
  phase: 0 | 1 | 2 | 3,
  cycleWeeks: ScheduleCycleWeeks,
): string {
  if (!YMD.test(anchorYmd) || cycleWeeks <= 1) return ''
  const maxPhase = Math.min(cycleWeeks - 1, 3)
  const clamped = Math.min(Math.max(phase, 0), maxPhase) as 0 | 1 | 2 | 3
  return addCalendarDaysYmdLocal(anchorYmd, clamped * 7)
}

/**
 * Data de referência exibida por fase: A = 1ª ocorrência; B/C/D = 2ª/3ª/4ª consecutiva.
 * A âncora persistida continua sendo sempre a 1ª ocorrência (semana 0 = fase A).
 */
export function cyclePhaseReferenceYmdLocal(
  dayOfWeek: number,
  phase: 0 | 1 | 2 | 3,
  cycleWeeks: ScheduleCycleWeeks,
  anchorYmd?: string | null,
): string {
  if (anchorYmd && YMD.test(anchorYmd)) {
    const fromAnchor = cyclePhaseReferenceYmdFromAnchor(anchorYmd, phase, cycleWeeks)
    if (fromAnchor) return fromAnchor
  }
  const maxPhase = cycleWeeks <= 1 ? 0 : Math.min(cycleWeeks - 1, 3)
  const clamped = Math.min(Math.max(phase, 0), maxPhase) as 0 | 1 | 2 | 3
  return nthOccurrenceWeekdayYmdLocal(dayOfWeek, clamped + 1)
}

/** @deprecated Use cyclePhaseReferenceYmdLocal */
export function fortnightPhaseReferenceYmdLocal(dayOfWeek: number, phase: 0 | 1): string {
  return cyclePhaseReferenceYmdLocal(dayOfWeek, phase, 2)
}

/** -1 = todas as semanas; 0..n = só quando o índice do ciclo bate. */
export function rowAppliesOnDate(
  rowPhase: number,
  anchorYmd: string | null,
  calendarYmd: string,
  cycleWeeks: ScheduleCycleWeeks = 2,
): boolean {
  if (rowPhase === -1) return true
  if (cycleWeeks <= 1) return false
  if (anchorYmd == null || !YMD.test(anchorYmd) || !YMD.test(calendarYmd)) return false
  return getCycleWeekIndex(anchorYmd, calendarYmd, cycleWeeks) === rowPhase
}

function gcd(a: number, b: number): number {
  let x = Math.abs(a)
  let y = Math.abs(b)
  while (y !== 0) {
    const t = y
    y = x % y
    x = t
  }
  return x || 1
}

/** Dois ciclos rotativos podem coincidir em alguma semana civil? */
function cyclicSchedulesOverlap(
  p1: number,
  cycleWeeks1: ScheduleCycleWeeks,
  p2: number,
  cycleWeeks2: ScheduleCycleWeeks,
): boolean {
  if (cycleWeeks1 <= 1 || cycleWeeks2 <= 1) return true
  const period = (cycleWeeks1 * cycleWeeks2) / gcd(cycleWeeks1, cycleWeeks2)
  for (let w = 0; w < period; w++) {
    if (modPositive(w, cycleWeeks1) === modPositive(p1, cycleWeeks1) &&
        modPositive(w, cycleWeeks2) === modPositive(p2, cycleWeeks2)) {
      return true
    }
  }
  return false
}

/**
 * Dois modos no mesmo weekday podem coincidir em alguma semana civil?
 * Semanal (-1) com qualquer outro implica possível sobreposição.
 */
export function schedulePhasesConflictOnSameWeekday(
  p1: number,
  p2: number,
  cycleWeeks1: ScheduleCycleWeeks = 2,
  cycleWeeks2: ScheduleCycleWeeks = 2,
): boolean {
  if (p1 === -1 || p2 === -1) return true
  if (cycleWeeks1 <= 1 || cycleWeeks2 <= 1) return true
  if (cycleWeeks1 === cycleWeeks2) {
    return p1 === p2
  }
  return cyclicSchedulesOverlap(p1, cycleWeeks1, p2, cycleWeeks2)
}

export function isRotatingSchedule(cycleWeeks: ScheduleCycleWeeks, phase: number): boolean {
  return cycleWeeks > 1 && phase >= 0
}

export function coerceScheduleCycleWeeksFromRow(v: unknown, phase: number): ScheduleCycleWeeks {
  const n = Number(v)
  if (n === 4) return 4
  if (n === 3) return 3
  if (n === 2) return 2
  if (phase >= 0 && phase <= 3) {
    if (phase <= 1) return 2
    if (phase === 2) return 3
    return 4
  }
  return 1
}
