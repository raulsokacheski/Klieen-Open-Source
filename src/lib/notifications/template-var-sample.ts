import 'server-only'

import { buildPublicScheduleUrl } from '@/lib/booking/public-schedule-url'
import {
  appointmentCountLabel,
  formatTargetDateLabel,
  formatTimeRangesLabel,
} from '@/lib/notifications/agenda-preview-utils'
import { minutesBeforeLabel } from '@/lib/notifications/advance-reminder-utils'
import { buildBookingTemplateVars } from '@/lib/notifications/booking-channel'
import {
  buildBookingNotificationPayload,
  formatLocationAddressLine,
} from '@/lib/notifications/booking-payload'
import { periodLabelMonths } from '@/lib/notifications/return-reminder-utils'
import { BOOKING_TEMPLATE_INSERT_VAR_GROUPS } from '@/app/(admin)/admin/booking-notification-templates/booking-template-insert-vars'

function patientPhoneForSample(phone: string): string {
  const trimmed = phone.trim()
  return trimmed || '(informe o telefone do teste)'
}

export type TemplateVarLocationInput = {
  businessId: string
  businessName: string
  businessSlug: string | null
  locationId: string
  locationName: string | null
  street: string | null
  number: string | null
  district: string | null
  zip: string | null
  city: string | null
  state: string | null
  latitude: number | null
  longitude: number | null
  googleMapsUrl: string | null
}

const SAMPLE_NEAR_MINUTES = 60
const SAMPLE_APPOINTMENT_COUNT = 3
const SAMPLE_INTERVAL_MONTHS = 6

function isoInSaoPaulo(offsetDays: number): string {
  const shifted = new Date(Date.now() + offsetDays * 24 * 60 * 60 * 1000)
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(shifted)
}

function clip(value: string, max = 500): string {
  const trimmed = value.trim()
  if (trimmed.length <= max) return trimmed
  return `${trimmed.slice(0, max)}…`
}

/** Variáveis no mesmo formato do envio. Endereço e Maps vêm da unidade; o resto é exemplo. */
export function buildTemplateVarSample(
  location: TemplateVarLocationInput,
  patientPhone: string,
): Record<string, string> {
  const formatted = formatLocationAddressLine({
    street: location.street,
    number: location.number,
    district: location.district,
    zip: location.zip,
    city: location.city,
    state: location.state,
  })
  const preferredDate = isoInSaoPaulo(1)
  const dueDate = isoInSaoPaulo(30)
  const previousDate = isoInSaoPaulo(0)
  const slug = location.businessSlug?.trim() || ''
  const payload = buildBookingNotificationPayload({
    event: 'booking_accepted',
    booking: {
      requestId: '00000000-0000-4000-8000-000000000001',
      status: 'scheduled',
      userId: null,
      notes: 'Exemplo de observação',
    },
    business: { id: location.businessId, name: location.businessName },
    patient: {
      name: 'João Paulo',
      phone: patientPhoneForSample(patientPhone),
      email: 'joao.paulo@exemplo.com',
      birthDate: '1990-05-15',
      convenio: 'Particular',
      contactPhoneAvailable: true,
    },
    professional: {
      id: null,
      name: 'Profissional exemplo',
      email: 'profissional@exemplo.com',
      phone: '5511999990000',
    },
    service: {
      id: null,
      name: 'Exame de vista',
      durationMin: 30,
      priceCents: 10000,
    },
    preference: { date: preferredDate, time: '09:00' },
    location: {
      id: location.locationId,
      name: location.locationName,
      address: {
        street: location.street,
        number: location.number,
        district: location.district,
        zip: location.zip,
        city: location.city,
        state: location.state,
        formatted,
        latitude: location.latitude,
        longitude: location.longitude,
        google_maps_url: location.googleMapsUrl,
        maps_url: null,
      },
    },
    scheduleChange: {
      previousPreferredDate: previousDate,
      previousPreferredTime: '08:00',
      newPreferredDate: preferredDate,
      newPreferredTime: '09:00',
    },
  })

  return buildBookingTemplateVars(payload, {
    minutes_before: String(SAMPLE_NEAR_MINUTES),
    minutes_before_label: minutesBeforeLabel(SAMPLE_NEAR_MINUTES),
    appointment_count: String(SAMPLE_APPOINTMENT_COUNT),
    appointment_count_label: appointmentCountLabel(SAMPLE_APPOINTMENT_COUNT),
    time_ranges_label: formatTimeRangesLabel([
      { startMinutes: 9 * 60, endMinutes: 12 * 60 },
    ]),
    target_date: preferredDate,
    target_date_label: formatTargetDateLabel(preferredDate),
    period_label: periodLabelMonths(SAMPLE_INTERVAL_MONTHS),
    due_date: dueDate,
    interval_months: String(SAMPLE_INTERVAL_MONTHS),
    public_booking_url: slug ? buildPublicScheduleUrl(slug) : '',
    delivery_error: 'exemplo: número sem WhatsApp',
  })
}

export function formatTemplateVarTestMessage(
  vars: Record<string, string>,
  locationLabel: string,
): string {
  const lines = [
    '*Teste de variáveis — KLIEEN*',
    locationLabel,
    '',
    'Endereço e Maps vêm do cadastro da unidade. O restante é exemplo fixo.',
    '',
  ]
  for (const group of BOOKING_TEMPLATE_INSERT_VAR_GROUPS) {
    lines.push(`*${group.group}*`)
    for (const item of group.items) {
      const value = clip(vars[item.var] ?? '')
      lines.push(`${item.var}: ${value || '(vazio)'}`)
    }
    lines.push('')
  }
  const text = lines.join('\n').trim()
  if (text.length <= 3900) return text
  return `${text.slice(0, 3900)}\n…`
}
