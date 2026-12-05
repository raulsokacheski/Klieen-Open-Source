import type { BookingRequest } from '@/lib/actions/booking-request'

export interface ClientRecord {
  key: string
  phone: string
  name: string
  businessPatientId: string | null
  cpfDigits: string | null
  city: string | null
  aliasCount: number
  hasCpf: boolean
  isDependent: boolean
  dependentLabel: string | null
  isManual: boolean
  manualId?: string
  bookings: BookingRequest[]
  lastBooking: BookingRequest | null
  totalBookings: number
}

export type BusinessPatientListItem = {
  id: string
  canonical_name: string
  canonical_phone: string
  cpf_digits: string | null
  city: string | null
  alias_count: number
}
