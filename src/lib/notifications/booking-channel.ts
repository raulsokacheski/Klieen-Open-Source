import 'server-only'

import { createAdminClient } from '@/lib/db-client/admin'
import {
  buildDeliveryNote,
  businessUsesClientWhatsApp,
  resolveBookingWhatsAppCredentials,
  sendWhatsAppText,
} from '@/lib/messaging'
import { insertBookingNativeNotificationLog } from '@/lib/notifications/booking-native-notification-log'
import {
  BOOKING_NOTIFICATION_EVENT_SUMMARY_PT,
  type BookingNotificationEvent,
} from '@/lib/notifications/booking-payload'
import {
  BUSINESS_DEFAULT_BOOKING_TEMPLATE_SEED_ROWS,
  KLIEEN_OFFICIAL_TEMPLATE_SEED_ROWS,
} from '@/lib/notifications/booking-template-defaults'
import {
  AGENDA_PREVIEW_WEBHOOK_EVENT,
  appointmentCountLabel,
  formatTargetDateLabel,
  formatTimeRangesLabel,
  mergeAppointmentIntervals,
} from '@/lib/notifications/agenda-preview-utils'
import { formatBookingTemplateDateVars } from '@/lib/notifications/booking-date-format'
import { resolveWhatsAppMapsShareUrl } from '@/lib/google-maps/whatsapp-share-url'
import {
  isPatientFailureAlertEnabled,
  isProfessionalPatientFailureAlertEnabled,
  isProfessionalTransactionalEventEnabled,
  isTransactionalEventEnabled,
  isTransactionalWhatsAppEvent,
  type ProfessionalTransactionalSettingsRow,
  type TransactionalWhatsAppBusinessRow,
} from '@/lib/notifications/transactional-notification-utils'
import {
  advanceReminderWebhookEvent,
  bookingScheduleFingerprint,
  minutesBeforeLabel,
  minutesUntilAppointmentBrt,
  type AdvanceReminderKind,
} from '@/lib/notifications/advance-reminder-utils'
import { RETURN_REMINDER_DUE_WEBHOOK_EVENT } from '@/lib/notifications/return-reminder-utils'
import { businessOwnerHasFeature } from '@/lib/plans/plan-gates'
import type { PlanFeatureKey } from '@/lib/plans/types'

export type BookingNotificationAudience = 'patient' | 'professional' | 'professional_on_patient_failure'

type BookingTemplateEvent =
  | BookingNotificationEvent
  | 'booking_reminder'
  | 'booking_reminder_24h'
  | 'booking_reminder_near'
  | 'professional_agenda_preview'
  | 'return_reminder_due'

function digitsOnly(raw: string): string {
  return raw.replace(/\D/g, '')
}

function stringify(v: unknown): string {
  if (v == null) return ''
  if (typeof v === 'string') return v
  if (typeof v === 'number' || typeof v === 'boolean') return String(v)
  return ''
}

/** Build flat string map for {{placeholder}} replacement do payload interno. */
export function buildBookingTemplateVars(
  payload: Record<string, unknown>,
  extra: Record<string, string> = {},
): Record<string, string> {
  const out: Record<string, string> = { ...extra }

  const header = payload.webhook_header as Record<string, unknown> | undefined
  if (header?.summary_pt != null) {
    out.summary_pt = stringify(header.summary_pt)
  }

  const keys: (keyof typeof payload)[] = [
    'webhook_event', 'business_id', 'business_name', 'professional_id', 'professional_name', 'professional_email', 'professional_phone',
    'patient_name', 'patient_phone', 'patient_email', 'patient_birth_date', 'patient_convenio',
    'preferred_date', 'preferred_time',
    'minutes_before', 'minutes_before_label',
    'appointment_count', 'appointment_count_label', 'time_ranges_label',
    'target_date', 'target_date_label',
    'period_label', 'due_date', 'public_booking_url', 'interval_months',
    'service_id', 'service_name', 'service_duration_min', 'service_price_cents', 'service_price_brl',
    'location_id', 'location_name',
    'notes', 'status', 'user_id', 'booking_request_id',
  ] as (keyof typeof payload)[]

  for (const k of keys) {
    const v = payload[k as string]
    if (v !== undefined && out[k as string] == null) {
      out[k as string] = stringify(v)
    }
  }

  const loc = payload.location as Record<string, unknown> | undefined
  const addr = loc?.address as Record<string, unknown> | undefined
  if (addr?.formatted != null) {
    out.location_address_formatted = stringify(addr.formatted)
  }
  // Só o Google Maps configurado. Sem link no cadastro, a variável fica vazia.
  const mapsFromPayload = resolveWhatsAppMapsShareUrl({
    googleMapsUrl: addr?.google_maps_url != null ? String(addr.google_maps_url) : null,
  })
  if (mapsFromPayload) {
    out.location_maps_url = mapsFromPayload
  }
  // Endereço legível + link limpo (não substituir o endereço por URL críptica).
  const addrLine = (out.location_address_formatted || '').trim()
  const mapsLine = (out.location_maps_url || '').trim()
  const mapsOrAddr =
    addrLine && mapsLine ? `${addrLine}\n${mapsLine}` : mapsLine || addrLine
  if (mapsOrAddr) {
    out.location_maps_or_address = mapsOrAddr
  }
  if (loc?.name != null && !out.location_name) {
    out.location_name = stringify(loc.name)
  }

  const sc = payload.schedule_change as Record<string, unknown> | undefined
  if (sc) {
    out.previous_preferred_date = stringify(sc.previous_preferred_date)
    out.previous_preferred_time = stringify(sc.previous_preferred_time)
    out.new_preferred_date = stringify(sc.new_preferred_date)
    out.new_preferred_time = stringify(sc.new_preferred_time)
  }

  const bookingNested = payload.booking as Record<string, unknown> | undefined
  if (bookingNested?.request_id != null && !out.booking_request_id) {
    out.booking_request_id = stringify(bookingNested.request_id)
  }

  const bizNested = payload.business as Record<string, unknown> | undefined
  if (!out.business_name?.trim() && bizNested?.name != null) {
    out.business_name = stringify(bizNested.name)
  }

  return formatBookingTemplateDateVars(out)
}

/** Garante `business_name` (cadastro em `businesses`) para identidade no WhatsApp do cliente. */
async function ensureTemplateVars(
  businessId: string,
  payload: Record<string, unknown>,
): Promise<Record<string, string>> {
  const vars = buildBookingTemplateVars(payload)
  if (vars.business_name?.trim()) return vars
  const admin = createAdminClient()
  const { data } = await admin.from('businesses').select('name').eq('id', businessId).maybeSingle()
  const n = String((data?.name as string | undefined) ?? '').trim()
  return { ...vars, business_name: n || 'Estabelecimento' }
}

/**
 * Replaces {{key}} placeholders. Unknown keys remain empty segment-safe.
 */
export function renderBookingTemplate(template: string, vars: Record<string, string>): string {
  return template.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key: string) => vars[key] ?? '')
}

type TemplateRows = Partial<Record<BookingNotificationAudience, string>>

const TEMPLATE_AUDIENCES: BookingNotificationAudience[] = [
  'patient',
  'professional',
  'professional_on_patient_failure',
]

function isTemplateAudience(a: string): a is BookingNotificationAudience {
  return (TEMPLATE_AUDIENCES as string[]).includes(a)
}

/** Preenche `out` com as seeds de código para o evento (fallback base). */
function seedTemplatesForEvent(
  out: TemplateRows,
  event: BookingTemplateEvent,
  seeds: readonly { event: string; audience: string; body_template: string }[],
): void {
  for (const seed of seeds) {
    if (seed.event !== event) continue
    if (isTemplateAudience(seed.audience)) {
      out[seed.audience] = seed.body_template
    }
  }
}

/**
 * Carrega templates de uma tabela global (KLIEEN ou Cliente) para um evento,
 * usando `seeds` como base e sobrescrevendo com o que houver no banco.
 */
async function loadGlobalTemplates(
  table: 'global_booking_notification_templates' | 'business_default_booking_notification_templates',
  event: BookingTemplateEvent,
  seeds: readonly { event: string; audience: string; body_template: string }[],
): Promise<TemplateRows> {
  const admin = createAdminClient()
  const out: TemplateRows = {}
  seedTemplatesForEvent(out, event, seeds)

  const { data, error } = await admin
    .from(table)
    .select('audience, body_template')
    .eq('event', event)

  if (!error && data) {
    for (const row of data) {
      const a = row.audience as string
      const body = String(row.body_template ?? '')
      if (isTemplateAudience(a)) out[a] = body
    }
  }

  return out
}

/**
 * Resolve os templates de um evento seguindo a ordem de precedência:
 *   1) WhatsApp próprio inativo        → Global KLIEEN
 *   2) WhatsApp próprio ativo           → Global do Cliente
 *   3) Cliente customizou (override on) → Customizado prevalece
 *
 * O critério de “WhatsApp próprio ativo” é o mesmo do envio
 * (`businessUsesClientWhatsApp`), para o texto customizado não cair no
 * template KLIEEN só porque `connected_whatsapp_digits` ficou vazio.
 */
async function loadTemplatesForEvent(event: BookingTemplateEvent, businessId: string): Promise<TemplateRows> {
  const usesOwnWhatsApp = await businessUsesClientWhatsApp(businessId)

  if (!usesOwnWhatsApp) {
    return loadGlobalTemplates(
      'global_booking_notification_templates',
      event,
      KLIEEN_OFFICIAL_TEMPLATE_SEED_ROWS,
    )
  }

  const out = await loadGlobalTemplates(
    'business_default_booking_notification_templates',
    event,
    BUSINESS_DEFAULT_BOOKING_TEMPLATE_SEED_ROWS,
  )

  const admin = createAdminClient()
  const { data: businessData, error: businessError } = await admin
    .from('business_booking_notification_templates')
    .select('audience, body_template, enabled_override')
    .eq('business_id', businessId)
    .eq('event', event)
    .eq('enabled_override', true)

  if (businessError || !businessData) return out

  for (const row of businessData) {
    const a = row.audience as string
    const body = String(row.body_template ?? '')
    if (!body.trim()) continue
    if (isTemplateAudience(a)) out[a] = body
  }

  return out
}

function phoneOk(digits: string): boolean {
  return digits.length >= 10
}

function patientContactPhoneUnavailable(vars: Record<string, unknown>): boolean {
  return vars.contact_phone_available === false
}

const NO_CONTACT_PHONE_SKIP_MSG = 'Paciente sem telefone cadastrado.'

async function logMessagingSend(params: {
  businessId: string
  webhookEvent: string
  bookingRequestId: string | null
  audience: BookingNotificationAudience
  messageBody: string
  sendResult: Awaited<ReturnType<typeof sendWhatsAppText>>
}): Promise<string | null> {
  const meta = buildDeliveryNote(params.sendResult)
  const ok = 'success' in params.sendResult && params.sendResult.success

  await insertBookingNativeNotificationLog({
    businessId: params.businessId,
    webhookEvent: params.webhookEvent,
    bookingRequestId: params.bookingRequestId,
    audience: params.audience,
    status: ok ? 'success' : 'error',
    errorMessage: meta.errorMessage,
    recipientSent: meta.recipientSent,
    deliveryNote: meta.deliveryNote,
    messageBody: params.messageBody,
  })

  return ok ? null : (meta.errorMessage ?? 'Não foi possível enviar a mensagem.')
}

function defaultReminderFallback(v: Record<string, string>): string {
  return `${headerBusiness(v)}🔔 *Lembrete do seu horário*

Olá ${v.patient_name || 'Paciente'}!

Só reforçando seu agendamento:
🩺 ${v.service_name || '-'}
👤 ${v.professional_name || '-'}
📅 ${v.preferred_date || '-'} · 🕐 ${v.preferred_time || '-'}
📍 ${v.location_name || '-'}
${v.location_maps_or_address || v.location_address_formatted || ''}

*Vai conseguir comparecer?* Responda confirmando — sua resposta nos ajuda a organizar o atendimento.

Te esperamos! 🙂`.trim()
}

/**
 * Prioridade de roteamento:
 * 1) WhatsApp do cliente conectado (`wa_enabled=true`)
 * 2) Instância oficial da Klieen
 */
export function routeBookingWebhookOrNative(businessId: string, payload: Record<string, unknown>): void {
  void runBookingWebhookOrNative(businessId, payload).catch(() => { /* ignore */ })
}

function bookingRequestIdFromPayload(payload: Record<string, unknown>): string | null {
  const top = payload.booking_request_id
  if (top != null && String(top).trim()) return String(top).trim()
  const b = payload.booking as Record<string, unknown> | undefined
  const rid = b?.request_id
  if (rid != null && String(rid).trim()) return String(rid).trim()
  return null
}

function professionalIdFromPayload(payload: Record<string, unknown>): string | null {
  const top = payload.professional_id
  if (top != null && String(top).trim()) return String(top).trim()
  const prof = payload.professional as Record<string, unknown> | undefined
  const nested = prof?.id
  if (nested != null && String(nested).trim()) return String(nested).trim()
  return null
}

function locationIdFromPayload(payload: Record<string, unknown>): string | null {
  const top = payload.location_id
  if (top != null && String(top).trim()) return String(top).trim()
  const loc = payload.location as Record<string, unknown> | undefined
  const nested = loc?.id
  if (nested != null && String(nested).trim()) return String(nested).trim()
  return null
}

function payloadString(payload: Record<string, unknown>, key: string): string {
  const v = payload[key]
  return v != null ? String(v).trim() : ''
}

const PROFESSIONAL_NOTIFICATIONS_DISABLED_MSG =
  'Trava geral de WhatsApp ativa para este profissional — mensagens automáticas bloqueadas.'

const LOCATION_NOTIFICATIONS_DISABLED_MSG =
  'Trava geral de WhatsApp ativa para esta unidade — mensagens automáticas bloqueadas.'

const BUSINESS_TRANSACTIONAL_DISABLED_MSG =
  'Notificação desativada nas configurações do negócio (Integrações → Notificações WhatsApp).'

const PLAN_TRANSACTIONAL_DISABLED_MSG =
  'Notificação automática não incluída no plano atual do negócio.'

function transactionalFeatureForEvent(event: BookingNotificationEvent): PlanFeatureKey | null {
  switch (event) {
    case 'booking_submitted':
      return 'whatsapp_transactional_submitted'
    case 'booking_accepted':
      return 'whatsapp_transactional_accepted'
    case 'booking_cancelled':
      return 'whatsapp_transactional_cancelled'
    case 'booking_rescheduled':
      return 'whatsapp_transactional_rescheduled'
    default:
      return null
  }
}

const PROFESSIONAL_TRANSACTIONAL_EVENT_DISABLED_MSG =
  'Mensagem transacional desativada para este profissional (Integrações → Notificações WhatsApp).'

const PROFESSIONAL_PATIENT_FAILURE_ALERT_DISABLED_MSG =
  'Aviso de falha ao profissional desativado para este profissional.'

const PATIENT_FAILURE_ALERT_DISABLED_MSG =
  'Aviso de falha ao profissional desativado nas configurações do negócio (Integrações → Notificações WhatsApp).'

async function loadBusinessTransactionalFlags(businessId: string): Promise<TransactionalWhatsAppBusinessRow | null> {
  const admin = createAdminClient()
  const { data } = await admin
    .from('businesses')
    .select(
      'whatsapp_notify_submitted_enabled, whatsapp_notify_accepted_enabled, whatsapp_notify_cancelled_enabled, whatsapp_notify_rescheduled_enabled, whatsapp_notify_patient_failure_enabled',
    )
    .eq('id', businessId)
    .maybeSingle()
  return data as TransactionalWhatsAppBusinessRow | null
}

async function loadProfessionalTransactionalSettings(
  professionalId: string | null | undefined,
): Promise<ProfessionalTransactionalSettingsRow | null> {
  if (!professionalId) return null
  const admin = createAdminClient()
  const { data } = await admin
    .from('business_professionals')
    .select(
      'booking_notifications_enabled, transactional_notify_submitted_enabled, transactional_notify_accepted_enabled, transactional_notify_cancelled_enabled, transactional_notify_rescheduled_enabled, transactional_patient_failure_alert_enabled',
    )
    .eq('id', professionalId)
    .maybeSingle()
  return data as ProfessionalTransactionalSettingsRow | null
}

async function businessTransactionalNotificationEnabled(
  businessId: string,
  event: BookingNotificationEvent,
  businessRow?: TransactionalWhatsAppBusinessRow | null,
): Promise<boolean> {
  if (!isTransactionalWhatsAppEvent(event)) return true
  const row = businessRow ?? (await loadBusinessTransactionalFlags(businessId))
  return isTransactionalEventEnabled(row, event)
}

async function logSkippedBusinessTransactionalNotifications(params: {
  businessId: string
  webhookEvent: string
  bookingRequestId: string | null
  message?: string
}): Promise<void> {
  const msg = params.message ?? BUSINESS_TRANSACTIONAL_DISABLED_MSG
  await insertBookingNativeNotificationLog({
    businessId: params.businessId,
    webhookEvent: params.webhookEvent,
    bookingRequestId: params.bookingRequestId,
    audience: 'patient',
    status: 'skipped',
    errorMessage: msg,
  })
  await insertBookingNativeNotificationLog({
    businessId: params.businessId,
    webhookEvent: params.webhookEvent,
    bookingRequestId: params.bookingRequestId,
    audience: 'professional',
    status: 'skipped',
    errorMessage: msg,
  })
}

async function professionalBookingNotificationsEnabled(
  professionalId: string | null | undefined,
): Promise<boolean> {
  if (!professionalId) return true
  const admin = createAdminClient()
  const { data } = await admin
    .from('business_professionals')
    .select('booking_notifications_enabled')
    .eq('id', professionalId)
    .maybeSingle()
  if (!data) return true
  return data.booking_notifications_enabled !== false
}

async function locationBookingNotificationsEnabled(
  locationId: string | null | undefined,
): Promise<boolean> {
  if (!locationId) return true
  const admin = createAdminClient()
  const { data } = await admin
    .from('business_locations')
    .select('booking_notifications_enabled')
    .eq('id', locationId)
    .maybeSingle()
  if (!data) return true
  return data.booking_notifications_enabled !== false
}

async function logSkippedLocationNotifications(params: {
  businessId: string
  webhookEvent: string
  bookingRequestId: string | null
}): Promise<void> {
  const msg = LOCATION_NOTIFICATIONS_DISABLED_MSG
  await insertBookingNativeNotificationLog({
    businessId: params.businessId,
    webhookEvent: params.webhookEvent,
    bookingRequestId: params.bookingRequestId,
    audience: 'patient',
    status: 'skipped',
    errorMessage: msg,
  })
  await insertBookingNativeNotificationLog({
    businessId: params.businessId,
    webhookEvent: params.webhookEvent,
    bookingRequestId: params.bookingRequestId,
    audience: 'professional',
    status: 'skipped',
    errorMessage: msg,
  })
}

async function logSkippedProfessionalNotifications(params: {
  businessId: string
  webhookEvent: string
  bookingRequestId: string | null
}): Promise<void> {
  const msg = PROFESSIONAL_NOTIFICATIONS_DISABLED_MSG
  await insertBookingNativeNotificationLog({
    businessId: params.businessId,
    webhookEvent: params.webhookEvent,
    bookingRequestId: params.bookingRequestId,
    audience: 'patient',
    status: 'skipped',
    errorMessage: msg,
  })
  await insertBookingNativeNotificationLog({
    businessId: params.businessId,
    webhookEvent: params.webhookEvent,
    bookingRequestId: params.bookingRequestId,
    audience: 'professional',
    status: 'skipped',
    errorMessage: msg,
  })
}

async function runBookingWebhookOrNative(
  businessId: string,
  payload: Record<string, unknown>,
): Promise<void> {
  const event = payload.webhook_event as BookingNotificationEvent | undefined
  if (
    event !== 'booking_submitted'
    && event !== 'booking_accepted'
    && event !== 'booking_cancelled'
    && event !== 'booking_rescheduled'
  ) {
    return
  }

  const bookingReqId = bookingRequestIdFromPayload(payload)
  const webhookEventStr = event
  const profId = professionalIdFromPayload(payload)
  const locationId = locationIdFromPayload(payload)

  const planFeature = transactionalFeatureForEvent(event)
  if (planFeature && !(await businessOwnerHasFeature(businessId, planFeature))) {
    await logSkippedBusinessTransactionalNotifications({
      businessId,
      webhookEvent: webhookEventStr,
      bookingRequestId: bookingReqId,
      message: PLAN_TRANSACTIONAL_DISABLED_MSG,
    })
    return
  }

  if (!(await businessTransactionalNotificationEnabled(businessId, event))) {
    await logSkippedBusinessTransactionalNotifications({
      businessId,
      webhookEvent: webhookEventStr,
      bookingRequestId: bookingReqId,
    })
    return
  }

  const businessFlags = await loadBusinessTransactionalFlags(businessId)
  const profSettings = await loadProfessionalTransactionalSettings(profId)

  if (profSettings?.booking_notifications_enabled === false) {
    await logSkippedProfessionalNotifications({
      businessId,
      webhookEvent: webhookEventStr,
      bookingRequestId: bookingReqId,
    })
    return
  }

  if (!(await locationBookingNotificationsEnabled(locationId))) {
    await logSkippedLocationNotifications({
      businessId,
      webhookEvent: webhookEventStr,
      bookingRequestId: bookingReqId,
    })
    return
  }

  if (!isTransactionalWhatsAppEvent(event) || !isProfessionalTransactionalEventEnabled(profSettings, event)) {
    await insertBookingNativeNotificationLog({
      businessId,
      webhookEvent: webhookEventStr,
      bookingRequestId: bookingReqId,
      audience: 'patient',
      status: 'skipped',
      errorMessage: PROFESSIONAL_TRANSACTIONAL_EVENT_DISABLED_MSG,
    })
    await insertBookingNativeNotificationLog({
      businessId,
      webhookEvent: webhookEventStr,
      bookingRequestId: bookingReqId,
      audience: 'professional',
      status: 'skipped',
      errorMessage: PROFESSIONAL_TRANSACTIONAL_EVENT_DISABLED_MSG,
    })
    return
  }

  const failureAlertEnabled =
    isPatientFailureAlertEnabled(businessFlags)
    && isProfessionalPatientFailureAlertEnabled(profSettings)

  const fireWhatsAppFailurePush = (
    reason: 'unavailable' | 'send_failed',
  ) => {
    if (!failureAlertEnabled) return
    void import('@/lib/push/send-booking-push').then(({ sendWhatsAppFailurePushFireAndForget }) => {
      sendWhatsAppFailurePushFireAndForget({
        businessId,
        professionalId: profId,
        locationId,
        bookingId: bookingReqId,
        patientName: payloadString(payload, 'patient_name'),
        preferredDate: payloadString(payload, 'preferred_date') || null,
        preferredTime: payloadString(payload, 'preferred_time') || null,
        reason,
      })
    })
  }

  const evo = await resolveBookingWhatsAppCredentials(businessId)
  if (!evo) {
    fireWhatsAppFailurePush('unavailable')
    return
  }

  const templates = await loadTemplatesForEvent(event, businessId)
  const baseVars = await ensureTemplateVars(businessId, payload)

  const patientDigits = digitsOnly(baseVars.patient_phone ?? '')
  const profDigits = digitsOnly(baseVars.professional_phone ?? '')

  let patientError: string | null = null

  if (patientContactPhoneUnavailable(baseVars)) {
    await insertBookingNativeNotificationLog({
      businessId,
      webhookEvent: webhookEventStr,
      bookingRequestId: bookingReqId,
      audience: 'patient',
      status: 'skipped',
      errorMessage: NO_CONTACT_PHONE_SKIP_MSG,
    })
  } else if (!phoneOk(patientDigits)) {
    patientError = 'Telefone do paciente ausente ou inválido para WhatsApp.'
    await insertBookingNativeNotificationLog({
      businessId,
      webhookEvent: webhookEventStr,
      bookingRequestId: bookingReqId,
      audience: 'patient',
      status: 'skipped',
      errorMessage: patientError,
    })
  } else {
    const patientBody = templates.patient?.trim()
      ? renderBookingTemplate(templates.patient, baseVars)
      : defaultPatientFallback(event, baseVars)

    const sendP = await sendWhatsAppText(evo, patientDigits, patientBody)
    patientError = await logMessagingSend({
      businessId,
      webhookEvent: webhookEventStr,
      bookingRequestId: bookingReqId,
      audience: 'patient',
      messageBody: patientBody,
      sendResult: sendP,
    })
    // Só push de falha quando o envio realmente falhou (ex.: servidor off) — não por telefone ausente.
    if (patientError != null) {
      fireWhatsAppFailurePush('send_failed')
    }
  }

  // Alert professional if patient message could not be sent (not when sem telefone cadastrado)
  if (patientError != null && !patientContactPhoneUnavailable(baseVars)) {
    if (profDigits.length >= 10) {
      if (!failureAlertEnabled) {
        const skipMsg = !isProfessionalPatientFailureAlertEnabled(profSettings)
          ? PROFESSIONAL_PATIENT_FAILURE_ALERT_DISABLED_MSG
          : PATIENT_FAILURE_ALERT_DISABLED_MSG
        await insertBookingNativeNotificationLog({
          businessId,
          webhookEvent: webhookEventStr,
          bookingRequestId: bookingReqId,
          audience: 'professional_on_patient_failure',
          status: 'skipped',
          errorMessage: skipMsg,
        })
      } else {
        const failVars = { ...baseVars, delivery_error: patientError }
        const failTpl = templates.professional_on_patient_failure?.trim()
        const failBody = failTpl
          ? renderBookingTemplate(failTpl, failVars)
          : defaultProfessionalPatientFailureFallback(failVars)

        const sendPf = await sendWhatsAppText(evo, profDigits, failBody)
        await logMessagingSend({
          businessId,
          webhookEvent: webhookEventStr,
          bookingRequestId: bookingReqId,
          audience: 'professional_on_patient_failure',
          messageBody: failBody,
          sendResult: sendPf,
        })
      }
    }
  }

  // Standard professional notification for the event context
  if (profDigits.length >= 10) {
    const profBody = templates.professional?.trim()
      ? renderBookingTemplate(templates.professional, baseVars)
      : defaultProfessionalFallback(event, baseVars)

    const sendProf = await sendWhatsAppText(evo, profDigits, profBody)
    await logMessagingSend({
      businessId,
      webhookEvent: webhookEventStr,
      bookingRequestId: bookingReqId,
      audience: 'professional',
      messageBody: profBody,
      sendResult: sendProf,
    })
  } else {
    await insertBookingNativeNotificationLog({
      businessId,
      webhookEvent: webhookEventStr,
      bookingRequestId: bookingReqId,
      audience: 'professional',
      status: 'skipped',
      errorMessage: 'Telefone do profissional ausente ou insuficiente para WhatsApp.',
    })
  }
}

export async function sendManualBookingReminderNative(params: {
  businessId: string
  bookingRequestId: string
  templateVarsPayload: Record<string, unknown>
}): Promise<{ error?: string }> {
  const evo = await resolveBookingWhatsAppCredentials(params.businessId)
  if (!evo) return { error: 'WhatsApp não configurado para este estabelecimento.' }

  // Manual reminder ignores general lock (trava geral) — intentional staff action.
  const vars = await ensureTemplateVars(params.businessId, params.templateVarsPayload)
  const patientDigits = digitsOnly(vars.patient_phone ?? '')
  if (patientContactPhoneUnavailable(vars)) {
    await insertBookingNativeNotificationLog({
      businessId: params.businessId,
      webhookEvent: 'booking_reminder',
      bookingRequestId: params.bookingRequestId,
      audience: 'patient',
      status: 'skipped',
      errorMessage: NO_CONTACT_PHONE_SKIP_MSG,
    })
    return { error: NO_CONTACT_PHONE_SKIP_MSG }
  }
  if (!phoneOk(patientDigits)) {
    await insertBookingNativeNotificationLog({
      businessId: params.businessId,
      webhookEvent: 'booking_reminder',
      bookingRequestId: params.bookingRequestId,
      audience: 'patient',
      status: 'skipped',
      errorMessage: 'Telefone do paciente ausente ou inválido para WhatsApp.',
    })
    return { error: 'Telefone do paciente ausente ou inválido para WhatsApp.' }
  }

  const templates = await loadTemplatesForEvent('booking_reminder', params.businessId)
  const patientBody = templates.patient?.trim()
    ? renderBookingTemplate(templates.patient, vars)
    : defaultReminderFallback(vars)

  const sent = await sendWhatsAppText(evo, patientDigits, patientBody)

  const sendError = await logMessagingSend({
    businessId: params.businessId,
    webhookEvent: 'booking_reminder',
    bookingRequestId: params.bookingRequestId,
    audience: 'patient',
    messageBody: patientBody,
    sendResult: sent,
  })

  if (sendError) return { error: sendError }
  return {}
}

/** Reenvio manual da confirmação (`booking_accepted`) — ignora trava geral do profissional. */
export async function sendManualBookingAcceptedNative(params: {
  businessId: string
  bookingRequestId: string
  templateVarsPayload: Record<string, unknown>
}): Promise<{ error?: string }> {
  const evo = await resolveBookingWhatsAppCredentials(params.businessId)
  if (!evo) return { error: 'WhatsApp não configurado para este estabelecimento.' }

  const vars = await ensureTemplateVars(params.businessId, params.templateVarsPayload)
  const patientDigits = digitsOnly(vars.patient_phone ?? '')
  if (patientContactPhoneUnavailable(vars)) {
    await insertBookingNativeNotificationLog({
      businessId: params.businessId,
      webhookEvent: 'booking_accepted',
      bookingRequestId: params.bookingRequestId,
      audience: 'patient',
      status: 'skipped',
      errorMessage: NO_CONTACT_PHONE_SKIP_MSG,
    })
    return { error: NO_CONTACT_PHONE_SKIP_MSG }
  }
  if (!phoneOk(patientDigits)) {
    await insertBookingNativeNotificationLog({
      businessId: params.businessId,
      webhookEvent: 'booking_accepted',
      bookingRequestId: params.bookingRequestId,
      audience: 'patient',
      status: 'skipped',
      errorMessage: 'Telefone do paciente ausente ou inválido para WhatsApp.',
    })
    return { error: 'Telefone do paciente ausente ou inválido para WhatsApp.' }
  }

  const templates = await loadTemplatesForEvent('booking_accepted', params.businessId)
  const patientBody = templates.patient?.trim()
    ? renderBookingTemplate(templates.patient, vars)
    : defaultPatientFallback('booking_accepted', vars)

  const sent = await sendWhatsAppText(evo, patientDigits, patientBody)

  const sendError = await logMessagingSend({
    businessId: params.businessId,
    webhookEvent: 'booking_accepted',
    bookingRequestId: params.bookingRequestId,
    audience: 'patient',
    messageBody: patientBody,
    sendResult: sent,
  })

  if (sendError) return { error: sendError }
  return {}
}

function defaultAdvanceReminderFallback(
  kind: AdvanceReminderKind,
  v: Record<string, string>,
): string {
  if (kind === '24h') {
    return `${headerBusiness(v)}📅 *Sua consulta é amanhã*

Olá ${v.patient_name || 'Paciente'}! 👋

Passando para lembrar do seu horário:
🩺 ${v.service_name || '-'}
👤 ${v.professional_name || '-'}
📅 ${v.preferred_date || '-'} · 🕐 ${v.preferred_time || '-'}
📍 ${v.location_name || '-'}
${v.location_maps_or_address || v.location_address_formatted || ''}

*Contamos com você amanhã.* Por favor, *responda esta mensagem* confirmando que virá.`.trim()
  }
  return `${headerBusiness(v)}⏰ *Faltam ${v.minutes_before_label || v.minutes_before || '-'} para sua consulta*

Olá ${v.patient_name || 'Paciente'}!

🩺 ${v.service_name || '-'}
👤 ${v.professional_name || '-'}
📅 ${v.preferred_date || '-'} · 🕐 ${v.preferred_time || '-'}
📍 ${v.location_name || '-'}
${v.location_maps_or_address || v.location_address_formatted || ''}

*Confirme que está a caminho* respondendo esta mensagem.`.trim()
}

async function markAdvanceReminderSent(params: {
  bookingRequestId: string
  kind: AdvanceReminderKind
  fingerprint: string
}): Promise<void> {
  const admin = createAdminClient()
  const patch =
    params.kind === '24h'
      ? { advance_reminder_24h_sent_for: params.fingerprint }
      : { advance_reminder_near_sent_for: params.fingerprint }
  await admin.from('booking_requests').update(patch).eq('id', params.bookingRequestId)
}

export async function sendAdvanceBookingReminderNative(params: {
  businessId: string
  bookingRequestId: string
  kind: AdvanceReminderKind
  templateVarsPayload: Record<string, unknown>
  nearMinutes?: number
}): Promise<{ error?: string; skipped?: boolean }> {
  const webhookEvent = advanceReminderWebhookEvent(params.kind)
  if (!(await businessOwnerHasFeature(params.businessId, 'advance_reminders'))) {
    return { skipped: true }
  }

  const evo = await resolveBookingWhatsAppCredentials(params.businessId)
  if (!evo) return { skipped: true }

  const admin = createAdminClient()
  const { data: businessRow } = await admin
    .from('businesses')
    .select('advance_reminders_enabled')
    .eq('id', params.businessId)
    .maybeSingle()
  if (businessRow?.advance_reminders_enabled === false) return { skipped: true }

  const profId = professionalIdFromPayload(params.templateVarsPayload)
  if (!(await professionalBookingNotificationsEnabled(profId))) return { skipped: true }
  if (!(await locationBookingNotificationsEnabled(locationIdFromPayload(params.templateVarsPayload)))) {
    return { skipped: true }
  }

  if (profId) {
    const { data: profRow } = await admin
      .from('business_professionals')
      .select('advance_reminders_enabled')
      .eq('id', profId)
      .maybeSingle()
    if (profRow?.advance_reminders_enabled === false) return { skipped: true }
  }

  const status = String(params.templateVarsPayload.status ?? '')
  if (status !== 'scheduled') return { skipped: true }

  const prefDate = String(params.templateVarsPayload.preferred_date ?? '').trim()
  const prefTime = String(params.templateVarsPayload.preferred_time ?? '').trim()
  const fingerprint = bookingScheduleFingerprint(prefDate, prefTime)
  if (!fingerprint) return { skipped: true }

  const sentCol = params.kind === '24h' ? 'advance_reminder_24h_sent_for' : 'advance_reminder_near_sent_for'
  const { data: bookingRow } = await admin
    .from('booking_requests')
    .select(sentCol)
    .eq('id', params.bookingRequestId)
    .maybeSingle()
  const alreadySent = (bookingRow as Record<string, string | null> | null)?.[sentCol]
  if (alreadySent === fingerprint) return { skipped: true }

  const nearMinConfigured = params.nearMinutes ?? 60
  const nearMinForMessage =
    params.kind === 'near'
      ? (minutesUntilAppointmentBrt(prefDate, prefTime) ?? nearMinConfigured)
      : nearMinConfigured
  const extra: Record<string, string> = {
    minutes_before: String(nearMinForMessage),
    minutes_before_label: minutesBeforeLabel(nearMinForMessage),
  }

  const vars = {
    ...(await ensureTemplateVars(params.businessId, params.templateVarsPayload)),
    ...extra,
  }
  const patientDigits = digitsOnly(vars.patient_phone ?? '')
  if (patientContactPhoneUnavailable(vars)) {
    await insertBookingNativeNotificationLog({
      businessId: params.businessId,
      webhookEvent,
      bookingRequestId: params.bookingRequestId,
      audience: 'patient',
      status: 'skipped',
      errorMessage: NO_CONTACT_PHONE_SKIP_MSG,
    })
    return { skipped: true }
  }
  if (!phoneOk(patientDigits)) {
    await insertBookingNativeNotificationLog({
      businessId: params.businessId,
      webhookEvent,
      bookingRequestId: params.bookingRequestId,
      audience: 'patient',
      status: 'skipped',
      errorMessage: 'Telefone do paciente ausente ou inválido para WhatsApp.',
    })
    return { skipped: true }
  }

  const templates = await loadTemplatesForEvent(webhookEvent, params.businessId)
  const patientBody = templates.patient?.trim()
    ? renderBookingTemplate(templates.patient, vars)
    : defaultAdvanceReminderFallback(params.kind, vars)

  const sent = await sendWhatsAppText(evo, patientDigits, patientBody)
  const sendError = await logMessagingSend({
    businessId: params.businessId,
    webhookEvent,
    bookingRequestId: params.bookingRequestId,
    audience: 'patient',
    messageBody: patientBody,
    sendResult: sent,
  })

  if (sendError) return { error: sendError }

  await markAdvanceReminderSent({
    bookingRequestId: params.bookingRequestId,
    kind: params.kind,
    fingerprint,
  })
  return {}
}

function defaultAgendaPreviewFallback(v: Record<string, string>): string {
  return `📅 *Sua agenda de amanhã*

Olá ${v.professional_name || 'Profissional'}!

Amanhã, ${v.target_date_label || v.target_date || '-'}, você tem *${v.appointment_count_label || v.appointment_count || '0'}*, com horários das ${v.time_ranges_label || '-'}.

Boa preparação! 🙂`.trim()
}

async function markAgendaPreviewSent(params: {
  professionalId: string
  targetDate: string
}): Promise<void> {
  const admin = createAdminClient()
  await admin.from('professional_agenda_preview_sent').upsert(
    {
      professional_id: params.professionalId,
      target_date: params.targetDate,
      sent_at: new Date().toISOString(),
    },
    { onConflict: 'professional_id,target_date' },
  )
}

export async function sendProfessionalAgendaPreviewNative(params: {
  businessId: string
  professionalId: string
  professionalName: string
  professionalPhone: string | null
  targetDate: string
  appointmentCount: number
  timeRangesLabel: string
}): Promise<{ error?: string; skipped?: boolean }> {
  const webhookEvent = AGENDA_PREVIEW_WEBHOOK_EVENT
  const hasWhatsAppPreviewFeature = await businessOwnerHasFeature(
    params.businessId,
    'whatsapp_agenda_preview',
  )

  const admin = createAdminClient()
  const { data: businessRow } = await admin
    .from('businesses')
    .select('agenda_preview_enabled, name')
    .eq('id', params.businessId)
    .maybeSingle()
  if (businessRow?.agenda_preview_enabled === false) return { skipped: true }

  if (!(await professionalBookingNotificationsEnabled(params.professionalId))) {
    return { skipped: true }
  }

  const { data: profRow } = await admin
    .from('business_professionals')
    .select('agenda_preview_enabled')
    .eq('id', params.professionalId)
    .maybeSingle()
  if (profRow?.agenda_preview_enabled === false) return { skipped: true }

  const { data: alreadySent } = await admin
    .from('professional_agenda_preview_sent')
    .select('professional_id')
    .eq('professional_id', params.professionalId)
    .eq('target_date', params.targetDate)
    .maybeSingle()
  if (alreadySent) return { skipped: true }

  let pushDelivered = false
  try {
    const { sendAgendaPreviewPush } = await import('@/lib/push/send-booking-push')
    pushDelivered = await sendAgendaPreviewPush({
      businessId: params.businessId,
      professionalId: params.professionalId,
      professionalName: params.professionalName,
      targetDate: params.targetDate,
      appointmentCount: params.appointmentCount,
    })
  } catch (e) {
    console.error(
      '[agenda-preview] push failed',
      e instanceof Error ? e.message : e,
    )
  }

  const evo = hasWhatsAppPreviewFeature
    ? await resolveBookingWhatsAppCredentials(params.businessId)
    : null

  let whatsappSent = false
  let whatsappError: string | undefined

  if (evo) {
    const profDigits = digitsOnly(params.professionalPhone ?? '')
    if (!phoneOk(profDigits)) {
      await insertBookingNativeNotificationLog({
        businessId: params.businessId,
        webhookEvent,
        bookingRequestId: null,
        audience: 'professional',
        status: 'skipped',
        errorMessage: 'Telefone do profissional ausente ou insuficiente para WhatsApp.',
      })
    } else {
      const count = params.appointmentCount
      const vars = await ensureTemplateVars(params.businessId, {
        webhook_event: webhookEvent,
        business_id: params.businessId,
        business_name: String(businessRow?.name ?? ''),
        professional_id: params.professionalId,
        professional_name: params.professionalName,
        professional_phone: params.professionalPhone ?? '',
        target_date: params.targetDate,
        target_date_label: formatTargetDateLabel(params.targetDate),
        appointment_count: String(count),
        appointment_count_label: appointmentCountLabel(count),
        time_ranges_label: params.timeRangesLabel,
      })

      const templates = await loadTemplatesForEvent(webhookEvent, params.businessId)
      const profBody = templates.professional?.trim()
        ? renderBookingTemplate(templates.professional, vars)
        : defaultAgendaPreviewFallback(vars)

      const sent = await sendWhatsAppText(evo, profDigits, profBody)
      const sendError = await logMessagingSend({
        businessId: params.businessId,
        webhookEvent,
        bookingRequestId: null,
        audience: 'professional',
        messageBody: profBody,
        sendResult: sent,
      })

      if (sendError) whatsappError = sendError
      else whatsappSent = true
    }
  }

  if (pushDelivered || whatsappSent) {
    await markAgendaPreviewSent({
      professionalId: params.professionalId,
      targetDate: params.targetDate,
    })
    return whatsappError && !pushDelivered ? { error: whatsappError } : {}
  }

  if (whatsappError) return { error: whatsappError }
  return { skipped: true }
}

function defaultReturnReminderDueFallback(v: Record<string, string>): string {
  return `🏥 *${v.business_name || 'Estabelecimento'}*

👋 Olá ${v.patient_name || 'Paciente'}!

Já faz *${v.period_label || '-'}* desde seu último atendimento com ${v.professional_name || 'nosso time'}.

Que tal agendar uma nova revisão?

📅 ${v.public_booking_url || 'Entre em contato conosco.'}`.trim()
}

export async function sendReturnReminderDueNative(params: {
  businessId: string
  recallId: string
  templateVarsPayload: Record<string, unknown>
}): Promise<{ error?: string; skipped?: boolean }> {
  const webhookEvent = RETURN_REMINDER_DUE_WEBHOOK_EVENT
  if (!(await businessOwnerHasFeature(params.businessId, 'return_reminders'))) {
    return { skipped: true }
  }

  const evo = await resolveBookingWhatsAppCredentials(params.businessId)
  if (!evo) return { skipped: true }

  const admin = createAdminClient()
  const { data: businessRow } = await admin
    .from('businesses')
    .select('return_reminders_enabled')
    .eq('id', params.businessId)
    .maybeSingle()
  if (businessRow?.return_reminders_enabled === false) return { skipped: true }

  const profId = professionalIdFromPayload(params.templateVarsPayload)
  if (!(await professionalBookingNotificationsEnabled(profId))) return { skipped: true }
  if (!(await locationBookingNotificationsEnabled(locationIdFromPayload(params.templateVarsPayload)))) {
    return { skipped: true }
  }

  if (profId) {
    const { data: profRow } = await admin
      .from('business_professionals')
      .select('return_reminders_enabled')
      .eq('id', profId)
      .maybeSingle()
    if (profRow?.return_reminders_enabled === false) return { skipped: true }
  }

  const vars = await ensureTemplateVars(params.businessId, params.templateVarsPayload)
  const patientDigits = digitsOnly(vars.patient_phone ?? '')
  if (patientContactPhoneUnavailable(vars)) {
    await insertBookingNativeNotificationLog({
      businessId: params.businessId,
      webhookEvent,
      bookingRequestId: params.recallId,
      audience: 'patient',
      status: 'skipped',
      errorMessage: NO_CONTACT_PHONE_SKIP_MSG,
    })
    return { skipped: true }
  }
  if (!phoneOk(patientDigits)) {
    await insertBookingNativeNotificationLog({
      businessId: params.businessId,
      webhookEvent,
      bookingRequestId: params.recallId,
      audience: 'patient',
      status: 'skipped',
      errorMessage: 'Telefone do paciente ausente ou inválido para WhatsApp.',
    })
    return { skipped: true }
  }

  const templates = await loadTemplatesForEvent(webhookEvent, params.businessId)
  const patientBody = templates.patient?.trim()
    ? renderBookingTemplate(templates.patient, vars)
    : defaultReturnReminderDueFallback(vars)

  const sent = await sendWhatsAppText(evo, patientDigits, patientBody)
  const sendError = await logMessagingSend({
    businessId: params.businessId,
    webhookEvent,
    bookingRequestId: params.recallId,
    audience: 'patient',
    messageBody: patientBody,
    sendResult: sent,
  })

  if (sendError) return { error: sendError }
  return {}
}

function headerBusiness(v: Record<string, string>): string {
  const n = (v.business_name || '').trim()
  return n ? `🏥 *${n}*\n\n` : ''
}

function defaultProfessionalPatientFailureFallback(v: Record<string, string>): string {
  const brand = headerBusiness(v)
  return `${brand}⚠️ *WhatsApp*

Não foi possível enviar mensagem ao paciente *${v.patient_name || '(sem nome)'}*.

❗ Motivo: ${v.delivery_error || '-'}

👉 Acesse o painel KLIEEN e avise manualmente.

Ref.: ${v.booking_request_id || '-'}`.trim()
}

function defaultPatientFallback(event: BookingNotificationEvent, v: Record<string, string>): string {
  const line = BOOKING_NOTIFICATION_EVENT_SUMMARY_PT[event]
  return `${headerBusiness(v)}📬 *${line}*

Olá ${v.patient_name || 'Paciente'}! 👋

🩺 *Serviço:* ${v.service_name || '-'}
📅 *Data:* ${v.preferred_date || '-'} · 🕐 *Horário:* ${v.preferred_time || '-'}
📍 *Local:* ${v.location_name || '-'}`.trim()
}

function defaultProfessionalFallback(event: BookingNotificationEvent, v: Record<string, string>): string {
  const h = headerBusiness(v)
  return `${h}📋 *${BOOKING_NOTIFICATION_EVENT_SUMMARY_PT[event]}*

👤 ${v.patient_name || '-'} · 📞 ${v.patient_phone || '-'}
🩺 ${v.service_name || '-'}
📅 ${v.preferred_date || '-'} ${v.preferred_time || ''}`.trim()
}
