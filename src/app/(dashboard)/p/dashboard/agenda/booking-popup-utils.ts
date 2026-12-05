import type { BookingRequest } from '@/lib/actions/booking-request'
import { formatRequestPhone } from '../requests/request-booking-utils'

export const BOOKING_STATUS_LABELS: Record<BookingRequest['status'], string> = {
  pending: 'Pendente',
  contacted: 'Pendente',
  scheduled: 'Agendado',
  cancelled: 'Cancelado',
  done: 'Concluído',
  late: 'Não compareceu',
}

/** Rótulo curto da origem do agendamento (ao lado do status). NULL = legado/desconhecido. */
export function bookingSourceShortLabel(
  source: BookingRequest['booking_source'] | undefined,
): string | null {
  if (source === 'public') return 'Link'
  if (source === 'dashboard_scheduled') return 'Manual'
  if (source === 'walk_in') return 'Avulso'
  return null
}

export function formatBookingDateLabel(iso: string): string {
  const d = new Date(`${iso}T12:00:00`)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short' })
}

export function formatTimeFromIso(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso.slice(11, 16)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export function canRescheduleBooking(status: BookingRequest['status']): boolean {
  return status === 'pending' || status === 'contacted' || status === 'scheduled'
}

export function canShowCheckIn(request: BookingRequest): boolean {
  return request.status === 'scheduled' && !request.checked_in_at && !request.session_started_at
}

export function canCancelCheckIn(request: BookingRequest): boolean {
  return Boolean(request.checked_in_at) && !request.session_started_at
}

export function bookingSessionCtaLabel(request: BookingRequest): string {
  if (request.session_started_at && !request.session_ended_at) return 'Continuar atendimento'
  if (request.status === 'done' || request.session_ended_at) return 'Ver atendimento'
  return 'Iniciar atendimento'
}

export function bookingPhoneLabel(request: BookingRequest): string {
  return formatRequestPhone(request.patient_phone, request.contact_phone_available)
}
