import type { TodayBooking } from '@/lib/actions/booking-request'
import { isBookingInSession, isBookingWaiting } from '@/lib/booking/booking-waiting-state'

export { isBookingInSession }

/** Métricas do dia na agenda de hoje (cards + lista fixa abaixo). */
export function computeTodayStatCounts(bookings: TodayBooking[]) {
  return {
    waitingCount: bookings.filter(isBookingWaiting).length,
    inSessionCount: bookings.filter(isBookingInSession).length,
    doneCount: bookings.filter((b) => b.status === 'done').length,
  }
}

export function resolveUpcomingScheduledCount(
  counts: { total: number; byProfessionalId: Record<string, number> },
  professionalId: string | null,
): number {
  if (professionalId) return counts.byProfessionalId[professionalId] ?? 0
  return counts.total
}
