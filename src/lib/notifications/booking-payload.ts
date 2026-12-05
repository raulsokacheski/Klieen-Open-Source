/**
 * Contrato interno do payload de notificações de agendamento.
 */

export type BookingNotificationEvent =
  | 'booking_submitted'
  | 'booking_accepted'
  | 'booking_cancelled'
  | 'booking_rescheduled'

/** Texto fixo por evento para fallback textual. */
export const BOOKING_NOTIFICATION_EVENT_SUMMARY_PT: Record<BookingNotificationEvent, string> = {
  booking_submitted: 'Cliente enviou um novo pedido de agendamento.',
  booking_accepted: 'Agendamento confirmado (pedido aceito pelo negócio).',
  booking_cancelled: 'Agendamento cancelado.',
  booking_rescheduled: 'Data ou horário do agendamento foi alterado (reagendamento).',
}

export const BOOKING_NOTIFICATION_SCHEMA_VERSION = 1 as const

export type BookingNotificationBooking = {
  requestId: string | null
  status: 'pending' | 'scheduled' | 'cancelled'
  userId: string | null
  notes: string | null
}

export type BookingNotificationBusiness = {
  id: string
  name?: string | null
}

export type BookingNotificationPatient = {
  name: string
  phone: string
  contactPhoneAvailable?: boolean
  email?: string | null
  birthDate?: string | null
  convenio?: string | null
}

export type BookingNotificationProfessional = {
  id: string | null
  name: string | null
  email: string | null
  phone: string | null
}

export type BookingNotificationService = {
  id: string | null
  name: string | null
  durationMin: number
  priceCents: number | null
}

export type BookingNotificationPreference = {
  date: string | null
  time: string | null
}

export type BookingNotificationLocationAddress = {
  street: string | null
  number: string | null
  district: string | null
  zip: string | null
  city: string | null
  state: string | null
  formatted: string | null
  latitude: number | null
  longitude: number | null
  /** URL/iframe do Google Maps configurado na unidade (cadastro). */
  google_maps_url: string | null
  /**
   * Link limpo abrível no WhatsApp (short/coords/busca). Preenchido na montagem;
   * preferir `location_maps_or_address` (endereço + link quando ambos existem).
   */
  maps_url: string | null
}

export type BookingNotificationLocation = {
  id: string | null
  name: string | null
  address: BookingNotificationLocationAddress
}

export function createEmptyLocationAddress(): BookingNotificationLocationAddress {
  return {
    street: null,
    number: null,
    district: null,
    zip: null,
    city: null,
    state: null,
    formatted: null,
    latitude: null,
    longitude: null,
    google_maps_url: null,
    maps_url: null,
  }
}

export function formatLocationAddressLine(parts: {
  street: string | null
  number: string | null
  district: string | null
  zip: string | null
  city: string | null
  state: string | null
}): string | null {
  const line1 = [parts.street, parts.number].filter(Boolean).join(', ')
  const chunks: string[] = []
  if (line1) chunks.push(line1)
  if (parts.district) chunks.push(parts.district)
  const cityState = [parts.city, parts.state].filter(Boolean).join('/')
  if (cityState) chunks.push(cityState)
  if (parts.zip) chunks.push(`CEP ${parts.zip}`)
  return chunks.length ? chunks.join(' — ') : null
}

export type BookingNotificationScheduleChange = {
  previousPreferredDate: string | null
  previousPreferredTime: string | null
  newPreferredDate: string | null
  newPreferredTime: string | null
}

export function formatServicePriceBrl(cents: number | null): string | null {
  if (cents == null || !Number.isFinite(cents)) return null
  const n = new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / 100)
  return `R$${n}`
}

export type BookingNotificationPayloadParts = {
  event: BookingNotificationEvent
  booking: BookingNotificationBooking
  business: BookingNotificationBusiness
  patient: BookingNotificationPatient
  professional: BookingNotificationProfessional
  service: BookingNotificationService
  preference: BookingNotificationPreference
  location: BookingNotificationLocation
  scheduleChange?: BookingNotificationScheduleChange | null
}

export function buildBookingNotificationPayload(
  parts: BookingNotificationPayloadParts,
): Record<string, unknown> {
  const loc = parts.location
  const biz = parts.business
  const pat = parts.patient
  const prof = parts.professional
  const svc = parts.service
  const pref = parts.preference
  const bkg = parts.booking
  const servicePriceBrl = formatServicePriceBrl(svc.priceCents)

  const patientNested: Record<string, unknown> = {
    name: pat.name,
    phone: pat.phone,
  }
  if (pat.email) patientNested.email = pat.email
  if (pat.birthDate) patientNested.birth_date = pat.birthDate
  if (pat.convenio?.trim()) patientNested.convenio = pat.convenio.trim()

  const body: Record<string, unknown> = {
    webhook_event: parts.event,
    webhook_header: {
      schema_version: BOOKING_NOTIFICATION_SCHEMA_VERSION,
      domain: 'booking_request',
      event: parts.event,
      summary_pt: BOOKING_NOTIFICATION_EVENT_SUMMARY_PT[parts.event],
    },
    business: { id: biz.id, name: biz.name ?? null },
    patient: patientNested,
    professional: { id: prof.id, name: prof.name, email: prof.email, phone: prof.phone },
    service: {
      id: svc.id,
      name: svc.name,
      duration_min: svc.durationMin,
      price_cents: svc.priceCents,
      price_brl: servicePriceBrl,
    },
    preference: { date: pref.date, time: pref.time },
    booking: { request_id: bkg.requestId, status: bkg.status, user_id: bkg.userId, notes: bkg.notes },
    business_id: biz.id,
    business_name: biz.name ?? null,
    professional_id: prof.id,
    professional_name: prof.name,
    professional_email: prof.email,
    professional_phone: prof.phone,
    patient_name: pat.name,
    patient_phone: pat.phone,
    contact_phone_available: pat.contactPhoneAvailable !== false,
    patient_email: pat.email ?? null,
    patient_birth_date: pat.birthDate ?? null,
    patient_convenio: pat.convenio ?? null,
    preferred_date: pref.date,
    preferred_time: pref.time,
    service_id: svc.id,
    service_name: svc.name,
    service_duration_min: svc.durationMin,
    service_price_cents: svc.priceCents,
    service_price_brl: servicePriceBrl,
    location_id: loc.id,
    location_name: loc.name,
    location: {
      id: loc.id,
      name: loc.name,
      address: {
        street: loc.address.street,
        number: loc.address.number,
        district: loc.address.district,
        zip: loc.address.zip,
        city: loc.address.city,
        state: loc.address.state,
        formatted: loc.address.formatted,
        latitude: loc.address.latitude,
        longitude: loc.address.longitude,
        google_maps_url: loc.address.google_maps_url,
        maps_url: loc.address.maps_url,
      },
    },
    notes: bkg.notes,
    status: bkg.status,
    user_id: bkg.userId,
  }

  if (parts.scheduleChange) {
    body.schedule_change = {
      previous_preferred_date: parts.scheduleChange.previousPreferredDate,
      previous_preferred_time: parts.scheduleChange.previousPreferredTime,
      new_preferred_date: parts.scheduleChange.newPreferredDate,
      new_preferred_time: parts.scheduleChange.newPreferredTime,
    }
  }
  if (parts.booking.requestId) body.booking_request_id = parts.booking.requestId

  return body
}
