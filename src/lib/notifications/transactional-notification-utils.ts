import type { BookingNotificationEvent } from '@/lib/notifications/booking-payload'

export const TRANSACTIONAL_WHATSAPP_EVENTS = [
  'booking_submitted',
  'booking_accepted',
  'booking_cancelled',
  'booking_rescheduled',
] as const satisfies readonly BookingNotificationEvent[]

export type TransactionalWhatsAppEvent = (typeof TRANSACTIONAL_WHATSAPP_EVENTS)[number]

export type TransactionalWhatsAppSettings = Record<TransactionalWhatsAppEvent, boolean> & {
  patient_failure_alert_enabled: boolean
}

export const TRANSACTIONAL_WHATSAPP_EVENT_LABELS: Record<TransactionalWhatsAppEvent, string> = {
  booking_submitted: 'Pedido enviado',
  booking_accepted: 'Agendamento confirmado',
  booking_cancelled: 'Agendamento cancelado',
  booking_rescheduled: 'Agendamento reagendado',
}

export const TRANSACTIONAL_WHATSAPP_EVENT_DESCRIPTIONS: Record<TransactionalWhatsAppEvent, string> = {
  booking_submitted:
    'Quando o paciente envia um novo pedido. Envia WhatsApp ao paciente e ao profissional.',
  booking_accepted:
    'Quando o agendamento é confirmado no painel. Envia WhatsApp ao paciente e ao profissional.',
  booking_cancelled:
    'Quando o agendamento é cancelado. Envia WhatsApp ao paciente e ao profissional.',
  booking_rescheduled:
    'Quando a data ou horário é alterado. Envia WhatsApp ao paciente e ao profissional.',
}

export const TRANSACTIONAL_PATIENT_FAILURE_ALERT_LABEL = 'Aviso de falha ao profissional'

export const TRANSACTIONAL_PATIENT_FAILURE_ALERT_DESCRIPTION =
  'Quando o WhatsApp do paciente falha (número inválido, sem WhatsApp, etc.), avisa o profissional com o motivo do erro. Não afeta a notificação normal do evento ao profissional.'

const BUSINESS_EVENT_COLUMN: Record<TransactionalWhatsAppEvent, keyof TransactionalWhatsAppBusinessRow> = {
  booking_submitted: 'whatsapp_notify_submitted_enabled',
  booking_accepted: 'whatsapp_notify_accepted_enabled',
  booking_cancelled: 'whatsapp_notify_cancelled_enabled',
  booking_rescheduled: 'whatsapp_notify_rescheduled_enabled',
}

const PROFESSIONAL_EVENT_COLUMN: Record<
  TransactionalWhatsAppEvent,
  keyof ProfessionalTransactionalSettingsRow
> = {
  booking_submitted: 'transactional_notify_submitted_enabled',
  booking_accepted: 'transactional_notify_accepted_enabled',
  booking_cancelled: 'transactional_notify_cancelled_enabled',
  booking_rescheduled: 'transactional_notify_rescheduled_enabled',
}

export type TransactionalWhatsAppBusinessRow = {
  whatsapp_notify_submitted_enabled?: boolean | null
  whatsapp_notify_accepted_enabled?: boolean | null
  whatsapp_notify_cancelled_enabled?: boolean | null
  whatsapp_notify_rescheduled_enabled?: boolean | null
  whatsapp_notify_patient_failure_enabled?: boolean | null
}

export type ProfessionalTransactionalSettingsRow = {
  booking_notifications_enabled?: boolean | null
  transactional_notify_submitted_enabled?: boolean | null
  transactional_notify_accepted_enabled?: boolean | null
  transactional_notify_cancelled_enabled?: boolean | null
  transactional_notify_rescheduled_enabled?: boolean | null
  transactional_patient_failure_alert_enabled?: boolean | null
}

export function isTransactionalWhatsAppEvent(
  event: string,
): event is TransactionalWhatsAppEvent {
  return (TRANSACTIONAL_WHATSAPP_EVENTS as readonly string[]).includes(event)
}

export function parseTransactionalWhatsAppSettings(
  row: TransactionalWhatsAppBusinessRow | null | undefined,
): TransactionalWhatsAppSettings {
  return {
    booking_submitted: row?.whatsapp_notify_submitted_enabled !== false,
    booking_accepted: row?.whatsapp_notify_accepted_enabled !== false,
    booking_cancelled: row?.whatsapp_notify_cancelled_enabled !== false,
    booking_rescheduled: row?.whatsapp_notify_rescheduled_enabled !== false,
    patient_failure_alert_enabled: row?.whatsapp_notify_patient_failure_enabled !== false,
  }
}

export function parseProfessionalTransactionalSettings(
  row: ProfessionalTransactionalSettingsRow | null | undefined,
): TransactionalWhatsAppSettings {
  return {
    booking_submitted: row?.transactional_notify_submitted_enabled !== false,
    booking_accepted: row?.transactional_notify_accepted_enabled !== false,
    booking_cancelled: row?.transactional_notify_cancelled_enabled !== false,
    booking_rescheduled: row?.transactional_notify_rescheduled_enabled !== false,
    patient_failure_alert_enabled: row?.transactional_patient_failure_alert_enabled !== false,
  }
}

export function transactionalEventColumn(
  event: TransactionalWhatsAppEvent,
): keyof TransactionalWhatsAppBusinessRow {
  return BUSINESS_EVENT_COLUMN[event]
}

export function professionalTransactionalEventColumn(
  event: TransactionalWhatsAppEvent,
): keyof ProfessionalTransactionalSettingsRow {
  return PROFESSIONAL_EVENT_COLUMN[event]
}

export function isTransactionalEventEnabled(
  row: TransactionalWhatsAppBusinessRow | null | undefined,
  event: TransactionalWhatsAppEvent,
): boolean {
  const col = BUSINESS_EVENT_COLUMN[event]
  return row?.[col] !== false
}

export function isProfessionalTransactionalEventEnabled(
  row: ProfessionalTransactionalSettingsRow | null | undefined,
  event: TransactionalWhatsAppEvent,
): boolean {
  if (row?.booking_notifications_enabled === false) return false
  const col = PROFESSIONAL_EVENT_COLUMN[event]
  return row?.[col] !== false
}

export function isPatientFailureAlertEnabled(
  row: TransactionalWhatsAppBusinessRow | null | undefined,
): boolean {
  return row?.whatsapp_notify_patient_failure_enabled !== false
}

export function isProfessionalPatientFailureAlertEnabled(
  row: ProfessionalTransactionalSettingsRow | null | undefined,
): boolean {
  if (row?.booking_notifications_enabled === false) return false
  return row?.transactional_patient_failure_alert_enabled !== false
}

/** True when any per-professional transactional toggle differs from default (all on). */
export function hasProfessionalTransactionalCustomizations(
  settings: TransactionalWhatsAppSettings,
): boolean {
  return (
    !settings.booking_submitted
    || !settings.booking_accepted
    || !settings.booking_cancelled
    || !settings.booking_rescheduled
    || !settings.patient_failure_alert_enabled
  )
}
