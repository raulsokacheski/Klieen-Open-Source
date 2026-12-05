/**
 * Intervalo visível da Agenda + buffer de prefetch (30 dias atrás / 30 à frente).
 * - day / week / month: o que a UI mostra
 * - buffer: janela carregada; só refetch quando a vista sai dela
 */

export type AgendaVisibleLayout = 'day' | 'week' | 'month'

export type AgendaVisibleRangeInput = {
  layout: AgendaVisibleLayout
  /** Vista dia: YYYY-MM-DD */
  selectedDate?: string | null
  /** Vista semana: offset em semanas relativo à semana corrente (0 = esta). */
  weekOffset?: number
  /** Vista mês: ano civil */
  year?: number
  /** Vista mês: mês 0–11 */
  month?: number
  /** Âncora para “hoje” (testes). Default: new Date(). */
  now?: Date
}

export type AgendaDateRange = { dateFrom: string; dateTo: string }

/** Dias para trás no buffer da Agenda (em relação à âncora). */
export const AGENDA_BUFFER_PAST_DAYS = 30
/** Dias à frente no buffer da Agenda (em relação à âncora). */
export const AGENDA_BUFFER_FUTURE_DAYS = 30

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

export function isoDateLocal(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

function isValidIsoDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false
  const [y, mo, d] = s.split('-').map(Number)
  const dt = new Date(y, mo - 1, d)
  return dt.getFullYear() === y && dt.getMonth() === mo - 1 && dt.getDate() === d
}

function parseIsoLocal(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** Domingo → sábado da semana que contém `anchor`, deslocada por `weekOffset`. */
export function weekRangeFromOffset(weekOffset: number, now: Date = new Date()): AgendaDateRange {
  const base = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const dow = base.getDay()
  const sunday = new Date(base)
  sunday.setDate(base.getDate() - dow + weekOffset * 7)
  const saturday = new Date(sunday)
  saturday.setDate(sunday.getDate() + 6)
  return { dateFrom: isoDateLocal(sunday), dateTo: isoDateLocal(saturday) }
}

/** Primeiro e último dia do mês civil. */
export function monthRange(year: number, monthIndex0: number): AgendaDateRange {
  const first = new Date(year, monthIndex0, 1)
  const last = new Date(year, monthIndex0 + 1, 0)
  return { dateFrom: isoDateLocal(first), dateTo: isoDateLocal(last) }
}

/** Buffer ± em torno de uma data ISO local. */
export function agendaBufferAroundIso(anchorIso: string): AgendaDateRange {
  const anchor = parseIsoLocal(anchorIso)
  const from = new Date(anchor)
  from.setDate(from.getDate() - AGENDA_BUFFER_PAST_DAYS)
  const to = new Date(anchor)
  to.setDate(to.getDate() + AGENDA_BUFFER_FUTURE_DAYS)
  return { dateFrom: isoDateLocal(from), dateTo: isoDateLocal(to) }
}

/** Prefetch SSR: hoje − 30 … hoje + 30. */
export function agendaInitialBufferRange(now: Date = new Date()): AgendaDateRange {
  return agendaBufferAroundIso(isoDateLocal(now))
}

/**
 * Novo buffer quando a vista sai da janela carregada.
 * Centraliza no meio do período visível.
 */
export function agendaBufferForVisibleRange(visible: AgendaDateRange): AgendaDateRange {
  const from = parseIsoLocal(visible.dateFrom)
  const to = parseIsoLocal(visible.dateTo)
  const mid = new Date((from.getTime() + to.getTime()) / 2)
  return agendaBufferAroundIso(isoDateLocal(mid))
}

/** True se o período visível está inteiro dentro do buffer já carregado. */
export function isAgendaRangeCoveredByBuffer(
  visible: AgendaDateRange,
  buffer: AgendaDateRange,
): boolean {
  return visible.dateFrom >= buffer.dateFrom && visible.dateTo <= buffer.dateTo
}

/**
 * @deprecated Prefer `agendaInitialBufferRange` para prefetch.
 * Mantido para compat: range só da vista padrão (semana/mês).
 */
export function agendaInitialVisibleRange(
  defaultLayout: 'week' | 'month',
  now: Date = new Date(),
): AgendaDateRange {
  if (defaultLayout === 'month') {
    return monthRange(now.getFullYear(), now.getMonth())
  }
  return weekRangeFromOffset(0, now)
}

export function agendaVisibleDateRange(input: AgendaVisibleRangeInput): AgendaDateRange {
  const now = input.now ?? new Date()

  if (input.layout === 'day') {
    const day = input.selectedDate
    if (day && isValidIsoDate(day)) {
      return { dateFrom: day, dateTo: day }
    }
    return weekRangeFromOffset(input.weekOffset ?? 0, now)
  }

  if (input.layout === 'week') {
    return weekRangeFromOffset(input.weekOffset ?? 0, now)
  }

  const year = input.year ?? now.getFullYear()
  const month = input.month ?? now.getMonth()
  return monthRange(year, month)
}
