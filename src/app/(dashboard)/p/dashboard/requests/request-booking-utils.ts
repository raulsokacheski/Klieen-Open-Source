import type { BookingRequest } from '@/lib/actions/booking-request'
import { PATIENT_CONTACT_PHONE_UNAVAILABLE_LABEL } from '@/lib/patients/contact-phone'

export function formatRequestDate(d: string | null) {
  if (!d) return null
  const [y, m, day] = d.split('-')
  return `${day}/${m}/${y}`
}

export function formatRequestPhone(p: string, contactPhoneAvailable?: boolean | null) {
  if (contactPhoneAvailable === false) return PATIENT_CONTACT_PHONE_UNAVAILABLE_LABEL
  let dig = p.replace(/\D/g, '')
  if (!dig) return PATIENT_CONTACT_PHONE_UNAVAILABLE_LABEL
  if (dig.startsWith('55') && (dig.length === 12 || dig.length === 13)) dig = dig.slice(2)
  if (dig.length === 11) return `(${dig.slice(0, 2)}) ${dig.slice(2, 7)}-${dig.slice(7)}`
  if (dig.length === 10) return `(${dig.slice(0, 2)}) ${dig.slice(2, 6)}-${dig.slice(6)}`
  return p
}

export function getRequestInitials(name: string) {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0])
    .join('')
    .toUpperCase()
}

export const REQUEST_STATUS_META = {
  pending: {
    label: 'Pendente',
    className: 'bg-error-container/30 text-error',
    dot: 'bg-error',
    cardTint:
      'border-l-[4px] border-error bg-error-container/[0.14] dark:bg-error-container/[0.18]',
  },
  contacted: {
    label: 'Contatado',
    className: 'bg-tertiary-container/40 text-tertiary',
    dot: 'bg-tertiary',
    cardTint:
      'border-l-[4px] border-tertiary bg-tertiary-container/[0.18] dark:bg-tertiary-container/[0.22]',
  },
} as const

export function buildRequestMetaLine(request: BookingRequest): string {
  const parts: string[] = [formatRequestPhone(request.patient_phone, request.contact_phone_available)]
  if (request.preferred_date) {
    const dateStr = formatRequestDate(request.preferred_date)
    if (dateStr) {
      parts.push(
        request.preferred_time
          ? `${dateStr} ${request.preferred_time.slice(0, 5)}`
          : dateStr,
      )
    }
  }
  if (request.service_name) parts.push(request.service_name)
  if (request.location_name) parts.push(request.location_name)
  if (request.professional_name) parts.push(request.professional_name)
  return parts.join(' · ')
}

export function isOpenRequestStatus(status: BookingRequest['status']) {
  return status === 'pending' || status === 'contacted'
}
