import { BOOKING_REQUESTS_DATE_RANGE_MAX_DAYS } from '@/lib/booking/booking-requests-date-range'
import { agendaInitialBufferRange } from '@/lib/booking/agenda-visible-range'

function isoDateLocal(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/**
 * Intervalo [hoje - pastDays, hoje + futureDays] (inclusive).
 * A API aceita no máximo BOOKING_REQUESTS_DATE_RANGE_MAX_DAYS (span inclusive = past + future + 1).
 */
function bookingRangePastFuture(
  pastDays: number,
  futureDays: number,
): { dateFrom: string; dateTo: string } {
  const max = BOOKING_REQUESTS_DATE_RANGE_MAX_DAYS
  let past = Math.max(0, pastDays)
  let future = Math.max(0, futureDays)

  while (past + future + 1 > max) {
    if (future > past && future > 0) future--
    else if (past > 0) past--
    else break
  }

  const anchor = new Date()
  const from = new Date(anchor)
  from.setDate(from.getDate() - past)
  const to = new Date(anchor)
  to.setDate(to.getDate() + future)

  return {
    dateFrom: isoDateLocal(from),
    dateTo: isoDateLocal(to),
  }
}

/** Prefetch SSR da Agenda: buffer hoje−30 / hoje+30. */
export function agendaBookingDateRange(): { dateFrom: string; dateTo: string } {
  return agendaInitialBufferRange()
}

/** Listagem de pacientes: histórico longo + futuros próximos (até o teto da API). */
export function patientsBookingDateRange(): { dateFrom: string; dateTo: string } {
  return bookingRangePastFuture(BOOKING_REQUESTS_DATE_RANGE_MAX_DAYS - 76, 75)
}

/** Janela ampla para listagens do dashboard (máx. 5 anos conforme API). */
export function dashboardBookingDateRange(): { dateFrom: string; dateTo: string } {
  return bookingRangePastFuture(BOOKING_REQUESTS_DATE_RANGE_MAX_DAYS - 76, 75)
}

/** Relatórios operacionais: histórico até o teto, até hoje. */
export function reportsBookingDateRange(): { dateFrom: string; dateTo: string } {
  return bookingRangePastFuture(BOOKING_REQUESTS_DATE_RANGE_MAX_DAYS - 1, 0)
}
