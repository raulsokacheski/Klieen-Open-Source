import type { BookingRequest } from '@/lib/actions/booking-request'

export function shouldOfferBookingConfirmationResend(request: BookingRequest): boolean {
  return request.status === 'scheduled' && request.confirmation_whatsapp_failed === true
}
