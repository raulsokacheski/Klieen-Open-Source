import type { BookingRequest } from '@/lib/actions/booking-request'

/** Data de referência BR (America/Sao_Paulo) para relatórios operacionais. */
export function effectiveServiceDateBr(
  request: Pick<BookingRequest, 'session_ended_at' | 'preferred_date'>,
): string | null {
  if (request.session_ended_at) {
    return new Date(request.session_ended_at).toLocaleDateString('en-CA', {
      timeZone: 'America/Sao_Paulo',
    })
  }
  return request.preferred_date
}
