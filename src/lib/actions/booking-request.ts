'use server'

import { revalidatePath } from 'next/cache'
import { revalidateBusinessOverviewCacheTag } from '@/lib/dashboard/cached-business-overview'
import { revalidateReportsCacheTag } from '@/lib/dashboard/cached-reports-data'
import type { ReturnReminderIntervalMonths } from '@/lib/notifications/return-reminder-utils'
import { createClient } from '@/lib/db-client/server'
import { createAdminClient } from '@/lib/db-client/admin'
import { getServerUser } from '@/lib/auth/server-user'
import { getTodayDateSaoPaulo, getNowTimeHmSaoPaulo } from '@/lib/date/brazil-today'
import { isBusinessPubliclyAvailable } from '@/lib/business/account-status'
import {
  buildBookingNotificationPayload,
  createEmptyLocationAddress,
  formatLocationAddressLine,
  type BookingNotificationEvent,
  type BookingNotificationLocation,
  type BookingNotificationScheduleChange,
} from '@/lib/notifications/booking-payload'
import { resolveWhatsAppMapsShareUrl } from '@/lib/google-maps/whatsapp-share-url'
import { routeBookingWebhookOrNative } from '@/lib/notifications/booking-channel'
import { enrichBookingRequestsWithConfirmationStatus } from '@/lib/notifications/booking-confirmation-delivery-status'
import { normalizeBrazilPhoneDigits } from '@/lib/phone/normalize-brazil-phone'
import { parseContactPhoneAvailableFlag } from '@/lib/patients/contact-phone'
import { resolveAutoAcceptRequests } from '@/lib/booking/auto-accept-default'
import { onlyPublicBookableServices } from '@/lib/booking/public-bookable-service'
import {
  filterScheduleRowsForCalendarDate,
  generateSlotsInRanges,
  isSlotStartInPastForDate,
  minSlotStartMinsForDate,
  pickProfessionalScheduleRowsForScope,
  professionalDayRowsToWorkingRanges,
  workingRangesFromBusinessWorkingDay,
} from '@/lib/booking/slot-generation'
import { resolveProfessionalWorkingRangesForDate, mapDbRowsToScheduleOverrideRows } from '@/lib/scheduling/schedule-overrides'
import {
  isAppointmentWithinWorkingRanges,
  resolveWorkingRangesForManualBooking,
} from '@/lib/booking/manual-schedule-hours'
import type { ScheduleOverrideDTO } from '@/lib/actions/schedule-overrides'
import {
  fetchScheduleBlockIntervals,
  isPreferredTimeBlockedByScheduleBlocks,
} from '@/lib/booking/schedule-blocks-query'
import { BOOKING_REQUESTS_DATE_RANGE_MAX_DAYS } from '@/lib/booking/booking-requests-date-range'
import { hasSingleflight, singleflight, singleflightSize } from '@/lib/async/singleflight'
import { TimeoutError, withTimeout } from '@/lib/async/with-timeout'
import { instrumentServerAction, instrumentSupabaseQuery } from '@/lib/monitoring/instrument'
import { BOOKING_LIST_FETCH_TIMEOUT_MS } from '@/lib/monitoring/thresholds'
import { fetchApplicableClosedDateRow } from '@/lib/booking/closed-date-scope'
import { hasDuplicateActiveBooking } from '@/lib/booking/duplicate-active-booking'
import { normalizePatientDisplayName } from '@/lib/patients/normalize-patient-name'
import { patientNamesMatch } from '@/lib/patients/patient-identity'
import {
  applyAgendaSlotIfMissing,
  deriveAgendaSlotFromSessionTimestamps,
} from '@/lib/booking/session-agenda-slot'
import {
  matchesWalkInPatient,
  pickClosestScheduledBookingId,
} from '@/lib/booking/reusable-scheduled-booking'
import {
  inputToConsultationBilling,
  validateConsultationBilling,
  type ConsultationBillingInput,
  type BillingPaymentMethod,
} from '@/lib/consultation-billing'
import type { OperationalCallerCtx } from '@/lib/dashboard/operational-booking-scope'
import {
  applyBookingRequestsListScope,
  assertOperationalBookingRowAllowed,
  assertOperationalLocationAllowed,
  assertOperationalProfessionalAllowed,
  scopeBookingRequestQuery,
} from '@/lib/dashboard/operational-booking-scope'
import { resolveBookingListAuth } from '@/lib/dashboard/caller-scope'
import {
  computeBaseServicesForBookingWithLinks,
  computeEffectiveServicesAtLocation,
  isProfessionalLinkedToServiceAtLocation,
  type ProfessionalServiceLinkRow,
} from '@/lib/booking/effective-services'
import { attachServiceLocationIds } from '@/lib/actions/services'
import { requireUpdatedRowId } from '@/lib/actions/require-updated-row'
import {
  ensureBookingBusinessPatientLinkedDetailed,
  ensureBookingBusinessPatientLinkedForBusiness,
  ensurePublicBookingBusinessPatientLinked,
} from '@/lib/patients/booking-patient-link'
import { completeActiveRecallsForPatient } from '@/lib/booking/complete-active-recalls'

type CallerCtx = OperationalCallerCtx

const BOOKING_BILLING_SELECT =
  ', billing_was_charged, billing_amount_cents, billing_payment_method, billing_card_installments, billing_payment_splits, billing_notes, billing_updated_at'

const BOOKING_SESSION_PAUSE_SELECT =
  ', session_paused_at, session_pause_accumulated_seconds, pre_attendance_ready_at, pre_attendance_ready_by, session_controller_user_id, session_controller_at'

const BOOKING_REQUEST_LIST_SELECT =
  'id, business_id, user_id, patient_name, patient_phone, contact_phone_available, person_profile_id, business_patient_id, preferred_date, preferred_time, service_id, service_name, service_duration_min, location_id, location_name, professional_id, professional_name, notes, patient_convenio, status, booking_source, created_at, checked_in_at, session_started_at, session_ended_at' +
  BOOKING_SESSION_PAUSE_SELECT

const BOOKING_REQUEST_LIST_SELECT_NO_CHECKED_IN =
  'id, business_id, user_id, patient_name, patient_phone, contact_phone_available, business_patient_id, preferred_date, preferred_time, service_id, service_name, service_duration_min, location_id, location_name, professional_id, professional_name, notes, patient_convenio, status, booking_source, created_at, session_started_at, session_ended_at' +
  BOOKING_SESSION_PAUSE_SELECT

/** Grade da agenda: sem user_id / person_profile (não usados na UI da grade). */
const BOOKING_REQUEST_AGENDA_SELECT =
  'id, business_id, patient_name, patient_phone, contact_phone_available, business_patient_id, preferred_date, preferred_time, service_id, service_name, service_duration_min, location_id, location_name, professional_id, professional_name, notes, patient_convenio, status, booking_source, created_at, checked_in_at, session_started_at, session_ended_at' +
  BOOKING_SESSION_PAUSE_SELECT

const BOOKING_REQUEST_AGENDA_SELECT_NO_CHECKED_IN =
  'id, business_id, patient_name, patient_phone, business_patient_id, preferred_date, preferred_time, service_id, service_name, service_duration_min, location_id, location_name, professional_id, professional_name, notes, patient_convenio, status, booking_source, created_at, session_started_at, session_ended_at' +
  BOOKING_SESSION_PAUSE_SELECT

/** Colunas enxutas para pacientes, relatórios e stats — evita billing/sessão/user_id. */
const BOOKING_REQUEST_REPORTS_SELECT =
  'id, business_id, patient_name, patient_phone, business_patient_id, preferred_date, preferred_time, service_id, service_name, service_duration_min, location_id, location_name, professional_id, professional_name, notes, patient_convenio, status, booking_source, created_at'

export type BookingListProfile = 'full' | 'agenda' | 'reports' | 'billing'

function isMissingCheckedInAtColumn(error: { message?: string } | null): boolean {
  return Boolean(error?.message?.toLowerCase().includes('checked_in_at'))
}

function isMissingBillingColumns(error: { message?: string } | null): boolean {
  const msg = error?.message?.toLowerCase() ?? ''
  return msg.includes('billing_was_charged') || msg.includes('billing_amount_cents') || msg.includes('billing_payment_method') || msg.includes('billing_payment_splits')
}

function bookingListSelect(includeCheckedIn: boolean, includeBilling: boolean): string {
  const base = includeCheckedIn ? BOOKING_REQUEST_LIST_SELECT : BOOKING_REQUEST_LIST_SELECT_NO_CHECKED_IN
  return includeBilling ? `${base}${BOOKING_BILLING_SELECT}` : base
}

function mapBookingListRow(businessId: string, row: Record<string, unknown>, includeCheckedIn: boolean): BookingRequest {
  return {
    business_id: businessId,
    person_profile_id: (row.person_profile_id as string | null) ?? null,
    checked_in_at: includeCheckedIn ? ((row.checked_in_at as string | null) ?? null) : null,
    patient_birth_date: null,
    patient_address_cep: null,
    patient_address_logradouro: null,
    patient_address_numero: null,
    patient_address_complemento: null,
    patient_address_bairro: null,
    patient_address_cidade: null,
    patient_address_estado: null,
    ...row,
    session_paused_at: (row.session_paused_at as string | null) ?? null,
    session_pause_accumulated_seconds:
      typeof row.session_pause_accumulated_seconds === 'number'
        ? row.session_pause_accumulated_seconds
        : 0,
    pre_attendance_ready_at: (row.pre_attendance_ready_at as string | null) ?? null,
    pre_attendance_ready_by: (row.pre_attendance_ready_by as string | null) ?? null,
    session_controller_user_id: (row.session_controller_user_id as string | null) ?? null,
    session_controller_at: (row.session_controller_at as string | null) ?? null,
  } as BookingRequest
}

type BookingListQueryBuilder = {
  select: (columns: string) => BookingListQueryBuilder
  eq: (column: string, value: string) => BookingListQueryBuilder
  gte: (column: string, value: string) => BookingListQueryBuilder
  lte: (column: string, value: string) => BookingListQueryBuilder
  in: (column: string, values: string[]) => BookingListQueryBuilder
  order: (
    column: string,
    options?: { ascending?: boolean; nullsFirst?: boolean },
  ) => BookingListQueryBuilder
  limit: (count: number) => BookingListQueryBuilder
  range: (from: number, to: number) => BookingListQueryBuilder
  then: PromiseLike<{ data: Record<string, unknown>[] | null; error: { message?: string } | null }>['then']
}

/** PostgREST/Supabase retorna no máx. ~1000 linhas por request sem `.range()`. */
const BOOKING_LIST_PAGE_SIZE = 1000
/** Teto de segurança ao paginar listas amplas (ex.: Meus Pacientes). */
const BOOKING_LIST_MAX_PAGES = 20

async function runBookingListQueryPaged(
  build: (select: string, from: number, to: number) => BookingListQueryBuilder,
  profile: BookingListProfile = 'full',
): Promise<{ rows: Record<string, unknown>[]; includeCheckedIn: boolean }> {
  const allRows: Record<string, unknown>[] = []
  let includeCheckedIn = false

  for (let page = 0; page < BOOKING_LIST_MAX_PAGES; page++) {
    const from = page * BOOKING_LIST_PAGE_SIZE
    const to = from + BOOKING_LIST_PAGE_SIZE - 1
    const { rows, includeCheckedIn: pageCheckedIn } = await runBookingListQuery(
      (select) => build(select, from, to),
      profile,
    )
    includeCheckedIn = pageCheckedIn
    if (!rows.length) break
    allRows.push(...rows)
    if (rows.length < BOOKING_LIST_PAGE_SIZE) break
  }

  return { rows: allRows, includeCheckedIn }
}

async function runBookingListQuery(
  build: (select: string) => BookingListQueryBuilder,
  profile: BookingListProfile = 'full',
): Promise<{ rows: Record<string, unknown>[]; includeCheckedIn: boolean }> {
  if (profile === 'reports') {
    const { data, error } = await build(BOOKING_REQUEST_REPORTS_SELECT)
    if (!error) {
      return { rows: (data ?? []) as Record<string, unknown>[], includeCheckedIn: false }
    }
    if (process.env.NODE_ENV === 'development') {
      console.error('[getBookingRequests] reports query failed:', error.message)
    }
    return { rows: [], includeCheckedIn: false }
  }

  if (profile === 'agenda') {
    for (const includeCheckedIn of [true, false]) {
      const select = includeCheckedIn
        ? BOOKING_REQUEST_AGENDA_SELECT
        : BOOKING_REQUEST_AGENDA_SELECT_NO_CHECKED_IN
      const { data, error } = await build(select)
      if (!error) {
        return { rows: (data ?? []) as Record<string, unknown>[], includeCheckedIn }
      }
      if (!isMissingCheckedInAtColumn(error)) {
        if (process.env.NODE_ENV === 'development') {
          console.error('[getBookingRequests] agenda query failed:', error.message)
        }
        return { rows: [], includeCheckedIn: false }
      }
    }
    return { rows: [], includeCheckedIn: false }
  }

  const attempts: Array<{ includeCheckedIn: boolean; includeBilling: boolean }> =
    profile === 'billing'
      ? [
          { includeCheckedIn: true, includeBilling: true },
          { includeCheckedIn: true, includeBilling: false },
        ]
      : [
          { includeCheckedIn: true, includeBilling: true },
          { includeCheckedIn: true, includeBilling: false },
          { includeCheckedIn: false, includeBilling: false },
        ]

  let lastError: { message?: string } | null = null
  for (const attempt of attempts) {
    const { data, error } = await build(bookingListSelect(attempt.includeCheckedIn, attempt.includeBilling))
    if (!error) {
      return { rows: (data ?? []) as Record<string, unknown>[], includeCheckedIn: attempt.includeCheckedIn }
    }
    lastError = error
    const billingMissing = isMissingBillingColumns(error)
    const checkedInMissing = isMissingCheckedInAtColumn(error)
    if (!billingMissing && !checkedInMissing) break
    if (billingMissing && !attempt.includeBilling) break
    if (checkedInMissing && !attempt.includeCheckedIn) break
  }

  if (lastError && process.env.NODE_ENV === 'development') {
    console.error('[getBookingRequests] query failed:', lastError.message)
  }
  return { rows: [], includeCheckedIn: true }
}

function revalidateConsultationBillingSurfaces(businessId?: string) {
  revalidatePath('/p/dashboard/agenda')
  revalidatePath('/p/dashboard/consultas')
  revalidatePath('/p/dashboard/patients')
  revalidatePath('/p/dashboard/session')
  revalidatePath('/p/dashboard/reports')
  revalidatePath('/p/dashboard/financeiro/lancamentos')
  revalidatePath('/p/dashboard/home')
  revalidatePath('/b/dashboard/home')
  revalidatePath('/b/dashboard/financeiro')
  revalidatePath('/b/dashboard/reports')
  if (businessId) {
    revalidateReportsCacheTag(businessId)
    revalidateBusinessOverviewCacheTag(businessId)
  }
}

/** Atualiza badge/sino após movimentação de solicitações de agendamento. */
function revalidateBookingNotificationSurfaces(businessId?: string) {
  revalidatePath('/p/dashboard', 'layout')
  revalidatePath('/b/dashboard', 'layout')
  revalidatePath('/p/dashboard/requests')
  revalidateConsultationBillingSurfaces(businessId)
}

export async function resolveCallerCtx(): Promise<CallerCtx | null> {
  const { resolveOperationalCallerCtx } = await import('@/lib/dashboard/caller-scope')
  return resolveOperationalCallerCtx()
}

async function completeRecallsAfterConsultationDone(
  ctx: CallerCtx,
  booking: { patient_phone?: string | null; professional_id?: string | null },
): Promise<void> {
  const patientPhone = String(booking.patient_phone ?? '').trim()
  if (!patientPhone) return

  await completeActiveRecallsForPatient({
    businessId: ctx.businessId,
    patientPhone,
    professionalId: (booking.professional_id as string | null) ?? null,
  })
}

export type BookingRequestState =
  | { success: true; name: string; autoAccepted: boolean }
  | { error: string }
  | undefined

export type CustomScheduleState =
  | { success: true }
  | { error: string }
  | undefined

// ── Available slots ───────────────────────────────────────────────────────────

function timeToMins(t: string): number {
  const [h, m] = String(t ?? '').split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

/** HH:MM válido. A grade do dia segue a duração do serviço, não um passo fixo de 15 min. */
function isValidHmTime(value: string): boolean {
  return /^([01]\d|2[0-3]):([0-5]\d)$/.test(value)
}

function isValidUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
}

const SIMPLE_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function validateOptionalPatientEmail(raw: string | undefined): { ok: true; value: string | null } | { ok: false; error: string } {
  const t = (raw ?? '').trim()
  if (!t) return { ok: true, value: null }
  if (!SIMPLE_EMAIL_REGEX.test(t)) return { ok: false, error: 'Informe um e-mail válido ou deixe em branco.' }
  return { ok: true, value: t.toLowerCase() }
}

function validateOptionalPatientBirthDate(
  raw: string | undefined,
): { ok: true; value: string | null } | { ok: false; error: string } {
  const t = (raw ?? '').trim()
  if (!t) return { ok: true, value: null }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return { ok: false, error: 'Data de nascimento inválida.' }
  const d = new Date(`${t}T12:00:00`)
  if (Number.isNaN(d.getTime())) return { ok: false, error: 'Data de nascimento inválida.' }
  const today = new Date()
  today.setHours(23, 59, 59, 999)
  if (d > today) return { ok: false, error: 'Informe uma data de nascimento no passado.' }
  if (d.getFullYear() < 1900) return { ok: false, error: 'Informe uma data de nascimento válida.' }
  return { ok: true, value: t }
}

function validateOptionalPatientConvenio(
  raw: string | undefined,
): { ok: true; value: string | null } | { ok: false; error: string } {
  const t = (raw ?? '').trim()
  if (!t) return { ok: true, value: null }
  if (t.length > 200) return { ok: false, error: 'O convênio deve ter no máximo 200 caracteres.' }
  return { ok: true, value: t }
}

/** Nome do negócio para payload (WhatsApp identifica o estabelecimento, não só o número Evolution). */
async function fetchBusinessNameForNotifications(businessId: string): Promise<string | null> {
  const admin = createAdminClient()
  const { data } = await admin
    .from('businesses')
    .select('name')
    .eq('id', businessId)
    .maybeSingle()
  const n = (data?.name as string | undefined)?.trim()
  return n || null
}

/** E-mail (vínculo) e telefone interno do profissional para notificações; usa service role. */
async function fetchProfessionalContactForNotifications(
  professionalId: string | null,
): Promise<{ email: string | null; phone: string | null }> {
  if (!professionalId || !isValidUuid(professionalId)) {
    return { email: null, phone: null }
  }
  const admin = createAdminClient()
  const { data } = await admin
    .from('business_professionals')
    .select('linked_user_email, business_professional_private(phone)')
    .eq('id', professionalId)
    .maybeSingle()

  if (!data) return { email: null, phone: null }
  const priv = data.business_professional_private as
    | { phone: string | null }
    | { phone: string | null }[]
    | null
    | undefined
  const phoneRow = Array.isArray(priv) ? priv[0] : priv
  return {
    email: (data.linked_user_email as string | null) ?? null,
    phone: phoneRow?.phone ?? null,
  }
}

/** `price_cents` do serviço em `business_services` (service role; garante valor atual do cadastro). */
async function fetchServicePriceForNotifications(
  businessId: string,
  serviceId: string | null,
): Promise<number | null> {
  if (!serviceId || !isValidUuid(serviceId)) return null
  const admin = createAdminClient()
  const { data } = await admin
    .from('business_services')
    .select('price_cents')
    .eq('business_id', businessId)
    .eq('id', serviceId)
    .maybeSingle()
  if (!data || data.price_cents == null) return null
  const n = Number(data.price_cents)
  return Number.isFinite(n) ? n : null
}

/** Endereço da unidade para notificações; restringe por `business_id` (service role). */
async function fetchLocationDetailsForNotifications(
  businessId: string,
  locationId: string | null,
): Promise<BookingNotificationLocation> {
  const empty = createEmptyLocationAddress()
  if (!locationId || !isValidUuid(locationId)) {
    return { id: null, name: null, address: empty }
  }
  const admin = createAdminClient()
  const { data } = await admin
    .from('business_locations')
    .select(
      'id, name, address_street, address_number, address_district, address_zip, address_city, address_state, latitude, longitude, google_maps_url',
    )
    .eq('business_id', businessId)
    .eq('id', locationId)
    .eq('is_active', true)
    .maybeSingle()

  if (!data) {
    return { id: locationId, name: null, address: empty }
  }

  const street = (data.address_street as string | null) ?? null
  const number = (data.address_number as string | null) ?? null
  const district = (data.address_district as string | null) ?? null
  const zip = (data.address_zip as string | null) ?? null
  const city = (data.address_city as string | null) ?? null
  const state = (data.address_state as string | null) ?? null
  const name = (data.name as string | null) ?? null
  const latitude = data.latitude != null ? Number(data.latitude) : null
  const longitude = data.longitude != null ? Number(data.longitude) : null
  const googleMapsUrl = String(data.google_maps_url ?? '').trim() || null
  const formatted = formatLocationAddressLine({ street, number, district, zip, city, state })
  const mapsUrl = resolveWhatsAppMapsShareUrl({ googleMapsUrl })

  return {
    id: data.id as string,
    name,
    address: {
      street,
      number,
      district,
      zip,
      city,
      state,
      formatted,
      latitude,
      longitude,
      google_maps_url: googleMapsUrl,
      maps_url: mapsUrl,
    },
  }
}

function mergeLocationForNotifications(
  fromDb: BookingNotificationLocation,
  fallbackId: string | null,
  fallbackName: string | null,
): BookingNotificationLocation {
  const id =
    fromDb.id ?? (fallbackId && isValidUuid(fallbackId) ? fallbackId : null)
  const name = fromDb.name ?? (fallbackName?.trim() ? fallbackName.trim() : null)
  return { id, name, address: fromDb.address }
}

export type NotifyBookingRequestAfterInsertParams = {
  businessId: string
  businessName: string | null
  bookingRequestId: string | null
  autoAccept: boolean
  userId: string | null
  patientName: string
  patientPhone: string
  patientEmail: string | null
  patientBirthDate: string | null
  patientConvenio: string | null
  notes: string | null
  serviceId: string | null
  serviceName: string | null
  serviceDurationMin: number
  professionalId: string | null
  professionalName: string | null
  locationId: string | null
  locationName: string | null
  preferredDate: string | null
  preferredTime: string | null
}

/**
 * Após inserir em `booking_requests`: dispara notificação WhatsApp nativa.
 * Com aceite automático usa `booking_accepted` e templates de confirmação (igual ao aceite manual).
 */
export async function notifyBookingRequestAfterInsert(
  p: NotifyBookingRequestAfterInsertParams,
): Promise<void> {
  const profPid = p.professionalId || null
  const svcIdForPrice = p.serviceId && isValidUuid(p.serviceId) ? p.serviceId : null
  const [profContact, locationFromDb, servicePriceCents] = await Promise.all([
    fetchProfessionalContactForNotifications(profPid),
    fetchLocationDetailsForNotifications(p.businessId, p.locationId || null),
    fetchServicePriceForNotifications(p.businessId, svcIdForPrice),
  ])
  const locationPayload = mergeLocationForNotifications(
    locationFromDb,
    p.locationId || null,
    p.locationName || null,
  )
  const event = p.autoAccept ? 'booking_accepted' : 'booking_submitted'
  const bookingStatus = p.autoAccept ? 'scheduled' : 'pending'

  const { sendBookingPushFireAndForget } = await import('@/lib/push/send-booking-push')
  sendBookingPushFireAndForget({
    event,
    businessId: p.businessId,
    professionalId: profPid,
    locationId: p.locationId || null,
    patientName: p.patientName,
    preferredDate: p.preferredDate || null,
    preferredTime: p.preferredTime || null,
    bookingId: p.bookingRequestId,
    serviceName: p.serviceName || null,
  })

  routeBookingWebhookOrNative(
    p.businessId,
    buildBookingNotificationPayload({
      event,
      booking: {
        requestId: p.bookingRequestId,
        status:    bookingStatus,
        userId:    p.userId ?? null,
        notes:     p.notes || null,
      },
      business: { id: p.businessId, name: p.businessName },
      patient: {
        name:      p.patientName,
        phone:     p.patientPhone,
        email:     p.patientEmail,
        birthDate: p.patientBirthDate,
        convenio:  p.patientConvenio,
      },
      professional: {
        id:    profPid,
        name:  p.professionalName || null,
        email: profContact.email,
        phone: profContact.phone,
      },
      service: {
        id:           p.serviceId || null,
        name:         p.serviceName || null,
        durationMin:  p.serviceDurationMin,
        priceCents:   servicePriceCents,
      },
      preference: {
        date: p.preferredDate || null,
        time: p.preferredTime || null,
      },
      location: locationPayload,
    }),
  )
}

function normalizePreferredTimeHm(t: string | null | undefined): string | null {
  if (t == null || !String(t).trim()) return null
  const s = String(t).trim()
  return s.length >= 5 ? s.slice(0, 5) : s
}

/** Monta o body do webhook a partir de uma linha de `booking_requests` (estado antes do update). */
async function bookingPayloadFromBookingRow(
  row: Record<string, unknown>,
  event: BookingNotificationEvent,
  opts: {
    bookingStatus: 'pending' | 'scheduled' | 'cancelled'
    preference?: { date: string | null; time: string | null }
    scheduleChange?: BookingNotificationScheduleChange | null
  },
) {
  const profId = (row.professional_id as string | null) ?? null
  const bizId = String(row.business_id)
  const svcId = (row.service_id as string | null) ?? null
  const locId = (row.location_id as string | null) ?? null
  const locName = (row.location_name as string | null) ?? null
  const [profContact, locationFromDb, priceCents, businessName] = await Promise.all([
    fetchProfessionalContactForNotifications(profId),
    fetchLocationDetailsForNotifications(bizId, locId),
    fetchServicePriceForNotifications(bizId, svcId),
    fetchBusinessNameForNotifications(bizId),
  ])
  const locationPayload = mergeLocationForNotifications(locationFromDb, locId, locName)
  const rowTime = (row.preferred_time as string | null) ?? null
  const pref = opts.preference ?? {
    date: (row.preferred_date as string | null) ?? null,
    time: normalizePreferredTimeHm(rowTime),
  }
  const prefTime = pref.time != null ? normalizePreferredTimeHm(pref.time) : null
  return buildBookingNotificationPayload({
    event,
    booking: {
      requestId: String(row.id),
      status:      opts.bookingStatus,
      userId:      (row.user_id as string | null) ?? null,
      notes:       (row.notes as string | null) ?? null,
    },
    business: { id: bizId, name: businessName },
    patient: {
      name:  String(row.patient_name ?? ''),
      phone: String(row.patient_phone ?? ''),
      contactPhoneAvailable: row.contact_phone_available !== false,
      email: (row.patient_email as string | null | undefined) ?? null,
      birthDate: row.patient_birth_date
        ? String(row.patient_birth_date).slice(0, 10)
        : null,
      convenio: (row.patient_convenio as string | null | undefined)?.trim()
        ? String(row.patient_convenio).trim()
        : null,
    },
    professional: {
      id:    profId,
      name:  (row.professional_name as string | null) ?? null,
      email: profContact.email,
      phone: profContact.phone,
    },
    service: {
      id:          svcId,
      name:        (row.service_name as string | null) ?? null,
      durationMin: Number(row.service_duration_min) || 30,
      priceCents,
    },
    preference: {
      date: pref.date,
      time: prefTime,
    },
    location: locationPayload,
    scheduleChange: opts.scheduleChange ?? undefined,
  })
}

/** Payload completo de confirmação a partir de uma linha de `booking_requests`. */
export async function buildAcceptedNotificationPayloadFromBookingRow(
  row: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  return bookingPayloadFromBookingRow(row, 'booking_accepted', { bookingStatus: 'scheduled' })
}

export type ReminderWebhookEvent = 'booking_reminder' | 'booking_reminder_24h' | 'booking_reminder_near'

const REMINDER_SUMMARY_PT: Record<ReminderWebhookEvent, string> = {
  booking_reminder: 'Lembrete manual de agendamento enviado pelo painel.',
  booking_reminder_24h: 'Lembrete automático enviado 24 horas antes da consulta.',
  booking_reminder_near: 'Lembrete automático enviado antes do horário da consulta.',
}

/** Payload for manual or automatic advance reminders (full template vars). */
export async function buildReminderPayloadFromBookingRow(
  row: Record<string, unknown>,
  webhookEvent: ReminderWebhookEvent,
): Promise<Record<string, unknown>> {
  const payload = await bookingPayloadFromBookingRow(row, 'booking_accepted', {
    bookingStatus: 'scheduled',
  })
  return {
    ...payload,
    webhook_event: webhookEvent,
    webhook_header: {
      ...(payload.webhook_header as Record<string, unknown>),
      event: webhookEvent,
      summary_pt: REMINDER_SUMMARY_PT[webhookEvent],
    },
  }
}

async function getBusinessWorkingDay(
  businessId: string,
  dayOfWeek: number,
  locationId?: string
): Promise<{ is_open: boolean; open_time: string | null; close_time: string | null } | null> {
  const supabase = await createClient()

  const baseQuery = supabase
    .from('business_working_days')
    .select('is_open, open_time, close_time')
    .eq('business_id', businessId)
    .eq('day_of_week', dayOfWeek)

  if (locationId) {
    const { data: specific } = await baseQuery.eq('location_id', locationId).maybeSingle()
    if (specific) return specific
  }

  const { data: global } = await baseQuery.is('location_id', null).maybeSingle()
  return global
}

async function getDayBreaks(
  businessId: string,
  dayOfWeek: number,
  locationId?: string
): Promise<{ start_time: string; end_time: string }[]> {
  const supabase = await createClient()

  const fetchBreaks = async (loc: string | null) => {
    const query = supabase
      .from('business_day_breaks')
      .select('start_time, end_time')
      .eq('business_id', businessId)
      .eq('day_of_week', dayOfWeek)

    if (loc) query.eq('location_id', loc)
    else query.is('location_id', null)

    const { data } = await query
    return (data ?? []) as { start_time: string; end_time: string }[]
  }

  if (!locationId) return fetchBreaks(null)

  const specific = await fetchBreaks(locationId)
  if (specific.length > 0) return specific
  return fetchBreaks(null)
}

/** Opções internas do painel (ex.: mostrar horários apesar de fechamento ou bloqueio). Público web não usa. */
export type GetAvailableSlotsOverrides = {
  ignoreClosedCalendar?: boolean
  ignoreScheduleBlocks?: boolean
}

/**
 * Generates time slots within the business (or professional) opening hours with `durationMin`
 * intervals, then excludes any slots already booked for that professional/business + date.
 */
export async function getAvailableSlots(
  businessId: string,
  date: string,       // YYYY-MM-DD
  durationMin: number, // service duration
  professionalId?: string,
  locationId?: string,
  /** Ao reagendar, exclui o próprio pedido da ocupação para o horário atual continuar aparecendo. */
  excludeBookingRequestId?: string,
  overrides?: GetAvailableSlotsOverrides
): Promise<string[]> {
  if (locationId && !isValidUuid(locationId)) return []
  if (professionalId && !isValidUuid(professionalId)) return []

  const supabase = await createClient()
  const dayOfWeek = new Date(date + 'T00:00:00').getDay()

  // Build bookings query with all filters applied before firing
  const bookingsQb = supabase
    .from('booking_slots_public')
    .select('preferred_time, service_duration_min')
    .eq('business_id', businessId)
    .eq('preferred_date', date)
  if (locationId) bookingsQb.or(`location_id.eq.${locationId},location_id.is.null`)
  else bookingsQb.is('location_id', null)
  if (professionalId) bookingsQb.or(`professional_id.eq.${professionalId},professional_id.is.null`)
  if (excludeBookingRequestId && isValidUuid(excludeBookingRequestId))
    bookingsQb.neq('id', excludeBookingRequestId)

  // Fire all independent DB queries in parallel instead of sequentially
  const blocksPromise = fetchScheduleBlockIntervals(supabase, {
    businessId,
    date,
    locationId: locationId ?? null,
    professionalId: professionalId ?? null,
  })

  const closedDatePromise = fetchApplicableClosedDateRow(supabase, {
    businessId,
    date,
    locationId: locationId ?? null,
    professionalIdForMatch:
      professionalId && isValidUuid(professionalId) ? professionalId : undefined,
  })

  const profSchedulePromise = professionalId
    ? supabase
        .from('professional_schedules')
        .select(
          'day_of_week, start_time, end_time, segment_index, break_start, break_end, location_id, fortnight_phase, schedule_cycle_weeks',
        )
        .eq('professional_id', professionalId)
        .order('day_of_week')
        .order('segment_index')
    : Promise.resolve({ data: null })

  const profAnchorPromise = professionalId
    ? supabase
        .from('business_professionals')
        .select('fortnight_anchor_date')
        .eq('id', professionalId)
        .maybeSingle()
    : Promise.resolve({ data: null })

  const todayForOverride = new Date()
  todayForOverride.setHours(0, 0, 0, 0)
  const todayYmdForOverride = `${todayForOverride.getFullYear()}-${String(todayForOverride.getMonth() + 1).padStart(2, '0')}-${String(todayForOverride.getDate()).padStart(2, '0')}`

  const profOverridePromise = professionalId
    ? supabase
        .from('professional_schedule_overrides')
        .select('location_id, start_time, end_time, segment_index, break_start, break_end, blocked_windows, is_day_block, only_this_schedule')
        .eq('professional_id', professionalId)
        .eq('override_date', date)
        .order('segment_index')
    : Promise.resolve({ data: null })

  const profOverrideAtLocPromise =
    professionalId && locationId
      ? supabase
          .from('professional_schedule_overrides')
          .select('id')
          .eq('professional_id', professionalId)
          .eq('location_id', locationId)
          .eq('is_day_block', false)
          .gte('override_date', todayYmdForOverride)
          .limit(1)
      : Promise.resolve({ data: null })

  const [closedDate, wd, breaksData, bookingsResult, profSchedulesRaw, profAnchorRow, scheduleBlockIntervals, profOverridesRaw, profOverrideAtLocRaw] =
    await Promise.all([
      closedDatePromise,
      getBusinessWorkingDay(businessId, dayOfWeek, locationId),
      getDayBreaks(businessId, dayOfWeek, locationId),
      bookingsQb,
      profSchedulePromise,
      profAnchorPromise,
      blocksPromise,
      profOverridePromise,
      profOverrideAtLocPromise,
    ])

  if (closedDate && !overrides?.ignoreClosedCalendar) return []

  const profRowsScoped =
    professionalId && profSchedulesRaw.data && profSchedulesRaw.data.length > 0
      ? pickProfessionalScheduleRowsForScope(profSchedulesRaw.data, locationId ?? null)
      : []

  const anchorRaw = profAnchorRow.data?.fortnight_anchor_date
  const anchorYmd =
    professionalId && anchorRaw != null ? String(anchorRaw).slice(0, 10) : null

  const dayRows = filterScheduleRowsForCalendarDate(
    profRowsScoped,
    dayOfWeek,
    date,
    professionalId ? anchorYmd : null,
  )

  const overrideRows = mapDbRowsToScheduleOverrideRows(profOverridesRaw.data)

  const hasRecurringAtLocation = Boolean(
    locationId &&
      (profSchedulesRaw.data ?? []).some(
        (r: { location_id?: string | null }) => r.location_id === locationId,
      ),
  )
  const hasOverridesAtLocation = Boolean(
    locationId && profOverrideAtLocRaw.data && profOverrideAtLocRaw.data.length > 0,
  )

  const resolvedOverrideRanges = professionalId
    ? resolveProfessionalWorkingRangesForDate({
        calendarYmd: date,
        dayOfWeek,
        locationId: locationId ?? null,
        overrideRows,
        allRecurringRows: (profSchedulesRaw.data ?? []) as Parameters<
          typeof resolveProfessionalWorkingRangesForDate
        >[0]['allRecurringRows'],
        anchorYmd: professionalId ? anchorYmd : null,
        hasRecurringAtLocation,
        hasOverridesAtLocation,
      })
    : null

  // ── Break windows for this weekday (negócio) ─────────────────────────────
  const breakIntervals = (breaksData ?? []).map(
    (b: { start_time: string; end_time: string }) => ({
      start: timeToMins(String(b.start_time).slice(0, 5)),
      end:   timeToMins(String(b.end_time).slice(0, 5)),
    })
  )

  const minMins = minSlotStartMinsForDate(date, durationMin)

  const bookedIntervals = (bookingsResult.data ?? []).map(
    (r: { preferred_time: string | null; service_duration_min: number | null }) => ({
      start: timeToMins(String(r.preferred_time).slice(0, 5)),
      end:   timeToMins(String(r.preferred_time).slice(0, 5)) + (r.service_duration_min ?? 30),
    })
  )

  let workingRanges: { start: number; end: number }[] = []

  const hasProfScheduleForScope = Boolean(professionalId && profRowsScoped.length > 0)

  if (resolvedOverrideRanges !== null) {
    workingRanges = resolvedOverrideRanges
  } else if (hasProfScheduleForScope && dayRows.length > 0) {
    workingRanges = professionalDayRowsToWorkingRanges(dayRows)
  } else if (hasProfScheduleForScope && dayRows.length === 0) {
    return []
  } else {
    workingRanges = workingRangesFromBusinessWorkingDay(wd)
    if (workingRanges.length === 0) return []
  }

  const blockIntervalsApplied = overrides?.ignoreScheduleBlocks ? [] : scheduleBlockIntervals
  return generateSlotsInRanges(workingRanges, breakIntervals, bookedIntervals, durationMin, minMins, blockIntervalsApplied)
}

/** Lista de slots exibidos nos pickers (apenas disponíveis após filtros server-side). */
export type SlotInfo = {
  time: string
  status: 'available'
}

export type RescheduleContextLocation = {
  id: string
  name: string
  is_main: boolean
}

export type RescheduleContextService = {
  id: string
  name: string
  duration_min: number
}

export type RescheduleContext = {
  current: {
    location_id: string | null
    location_name: string | null
    service_id: string | null
    service_name: string | null
    service_duration_min: number
    professional_id: string | null
    status: BookingRequest['status']
  }
  locations: RescheduleContextLocation[]
  servicesByLocationId: Record<string, RescheduleContextService[]>
}

export type RescheduleSlotsOptions = {
  locationId?: string | null
  serviceDurationMin?: number
}

export type RescheduleBookingOptions = {
  locationId?: string | null
  serviceId?: string | null
  /** Horário manual fora da grade (dia fechado, bloqueio ou fora do expediente). */
  confirmOverrideBlocked?: boolean
}

type RescheduleLocationRow = { id: string; name: string; is_main: boolean | null }

async function resolveEligibleRescheduleLocations(
  supabase: Awaited<ReturnType<typeof createClient>>,
  ctx: CallerCtx,
  professionalId: string | null,
  currentLocationId: string | null,
): Promise<RescheduleContextLocation[]> {
  const { data: allLocations } = await supabase
    .from('business_locations')
    .select('id, name, is_main')
    .eq('business_id', ctx.businessId)
    .eq('is_active', true)
    .order('is_main', { ascending: false })
    .order('created_at', { ascending: true })

  const activeLocations = (allLocations ?? []) as RescheduleLocationRow[]
  let locationIds: string[] = []

  if (professionalId && isValidUuid(professionalId)) {
    const { getProfessionalAgendaLocationIds } = await import('./professional-agenda-locations')
    const accessIds = await getProfessionalAgendaLocationIds(professionalId)
    if (accessIds.length > 0) {
      locationIds = accessIds
    } else {
      const { data: scheduleRows } = await supabase
        .from('professional_schedules')
        .select('location_id')
        .eq('professional_id', professionalId)
      locationIds = [
        ...new Set(
          (scheduleRows ?? [])
            .map((row) => row.location_id as string | null)
            .filter((id): id is string => id != null && isValidUuid(id)),
        ),
      ]
    }
  }

  let eligible = activeLocations
  if (locationIds.length > 0) {
    const idSet = new Set(locationIds)
    eligible = activeLocations.filter((location) => idSet.has(location.id))
  }

  if (ctx.isSecretariado && ctx.allowedLocationIds?.length) {
    const allowed = new Set(ctx.allowedLocationIds)
    eligible = eligible.filter((location) => allowed.has(location.id))
  }

  if (
    currentLocationId &&
    isValidUuid(currentLocationId) &&
    !eligible.some((location) => location.id === currentLocationId)
  ) {
    const currentRow = activeLocations.find((location) => location.id === currentLocationId)
    if (currentRow) {
      eligible = [currentRow, ...eligible]
    }
  }

  return eligible.map((location) => ({
    id: location.id,
    name: location.name,
    is_main: Boolean(location.is_main),
  }))
}

/** Contexto para reagendamento: unidades elegíveis e serviços por unidade. */
export async function getRescheduleContext(
  requestId: string,
): Promise<RescheduleContext | null> {
  if (!isValidUuid(requestId)) return null

  const supabase = await createClient()
  const ctx = await resolveCallerCtx()
  if (!ctx) return null

  let reqQuery = supabase
    .from('booking_requests')
    .select(
      'location_id, location_name, service_id, service_name, service_duration_min, professional_id, status',
    )
    .eq('id', requestId)
    .eq('business_id', ctx.businessId)
  reqQuery = scopeBookingRequestQuery(reqQuery, ctx)
  const { data: req } = await reqQuery.single()
  if (!req) return null

  const rowGate = assertOperationalBookingRowAllowed(ctx, req)
  if (!rowGate.ok) return null

  const professionalId = (req.professional_id as string | null) ?? null
  const currentLocationId = (req.location_id as string | null) ?? null

  const catalog = ctx.isSecretariado ? createAdminClient() : supabase
  const [locations, { data: rawServices }] = await Promise.all([
    resolveEligibleRescheduleLocations(supabase, ctx, professionalId, currentLocationId),
    catalog
      .from('business_services')
      .select('id, name, duration_min, location_id, is_active')
      .eq('business_id', ctx.businessId)
      .eq('is_active', true)
      .order('sort_order', { ascending: true })
      .order('name', { ascending: true }),
  ])

  const services = await attachServiceLocationIds(catalog, rawServices ?? [])
  const serviceLinks: ProfessionalServiceLinkRow[] =
    professionalId && isValidUuid(professionalId)
      ? await (
          await import('./professionals')
        ).getPublicProfessionalServiceLinks([professionalId])
      : []

  const servicesByLocationId: Record<string, RescheduleContextService[]> = {}
  const selectedProfessional =
    professionalId && isValidUuid(professionalId) ? { id: professionalId } : null

  for (const location of locations) {
    const baseServices = computeBaseServicesForBookingWithLinks(
      services,
      serviceLinks,
      location.id,
    )
    const effective = computeEffectiveServicesAtLocation(
      selectedProfessional,
      location.id,
      baseServices,
      serviceLinks,
    )
    servicesByLocationId[location.id] = effective.map((service) => ({
      id: service.id,
      name: service.name,
      duration_min: service.duration_min ?? 30,
    }))
  }

  return {
    current: {
      location_id: currentLocationId,
      location_name: (req.location_name as string | null) ?? null,
      service_id: (req.service_id as string | null) ?? null,
      service_name: (req.service_name as string | null) ?? null,
      service_duration_min: (req.service_duration_min as number | null) ?? 30,
      professional_id: professionalId,
      status: req.status as BookingRequest['status'],
    },
    locations,
    servicesByLocationId,
  }
}

/**
 * Returns the set of weekday numbers (0=Sun … 6=Sat) on which the professional
 * of a given booking request is available. Used by the reschedule calendar to
 * grey out days the professional does not work.
 *
 * Priority: professional_schedules rows → business_working_days rows.
 */
export async function getWorkingDaysForReschedule(
  requestId: string,
  locationIdOverride?: string | null,
): Promise<number[]> {
  if (!isValidUuid(requestId)) return []

  const supabase = await createClient()
  const ctx = await resolveCallerCtx()
  if (!ctx) return []

  let reqQuery = supabase
    .from('booking_requests')
    .select('professional_id, location_id')
    .eq('id', requestId)
    .eq('business_id', ctx.businessId)
  reqQuery = scopeBookingRequestQuery(reqQuery, ctx)
  const { data: req } = await reqQuery.single()

  if (!req) return []

  const professionalId = (req.professional_id as string | null) ?? undefined
  const locationId =
    locationIdOverride && isValidUuid(locationIdOverride)
      ? locationIdOverride
      : ((req.location_id as string | null) ?? undefined)

  // 1. Try professional-level schedule scoped to location
  if (professionalId && isValidUuid(professionalId)) {
    const { data: profSchedules } = await supabase
      .from('professional_schedules')
      .select('day_of_week, location_id')
      .eq('professional_id', professionalId)

    if (profSchedules && profSchedules.length > 0) {
      let scoped = profSchedules as { day_of_week: number; location_id: string | null }[]
      if (locationId) {
        const atLocation = scoped.filter((row) => row.location_id === locationId)
        scoped = atLocation.length > 0 ? atLocation : scoped.filter((row) => row.location_id == null)
      }
      const days = [...new Set(scoped.map((row) => row.day_of_week))]
      if (days.length > 0) return days.sort((a, b) => a - b)
    }
  }

  // 2. Fall back to business working days
  const baseQuery = supabase
    .from('business_working_days')
    .select('day_of_week, is_open')
    .eq('business_id', ctx.businessId)

  let rows: { day_of_week: number; is_open: boolean }[] | null = null
  if (locationId && isValidUuid(locationId)) {
    const { data } = await baseQuery.eq('location_id', locationId)
    if (data && data.length > 0) rows = data as { day_of_week: number; is_open: boolean }[]
  }
  if (!rows) {
    const { data } = await baseQuery.is('location_id', null)
    rows = (data ?? []) as { day_of_week: number; is_open: boolean }[]
  }

  return rows.filter((row) => row.is_open).map((row) => row.day_of_week)
}

/**
 * Horários livres para reagendar (exclui ocupação alheia e intervalos do dia).
 * O próprio pedido é ignorado na ocupação para o horário atual permanecer selecionável.
 */
export async function getSlotsForReschedule(
  requestId: string,
  date: string,
  opts?: RescheduleSlotsOptions,
): Promise<SlotInfo[]> {
  if (!isValidUuid(requestId)) return []
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return []

  const supabase = await createClient()
  const ctx = await resolveCallerCtx()
  if (!ctx) return []

  let reqQuery = supabase
    .from('booking_requests')
    .select('professional_id, service_duration_min, location_id')
    .eq('id', requestId)
    .eq('business_id', ctx.businessId)
  reqQuery = scopeBookingRequestQuery(reqQuery, ctx)
  const { data: req } = await reqQuery.single()

  if (!req) return []

  const locationId =
    opts?.locationId && isValidUuid(opts.locationId)
      ? opts.locationId
      : ((req.location_id as string | null) ?? undefined)
  const durationMin =
    typeof opts?.serviceDurationMin === 'number' && opts.serviceDurationMin > 0
      ? opts.serviceDurationMin
      : ((req.service_duration_min as number | null) ?? 30)

  const times = await getAvailableSlots(
    ctx.businessId,
    date,
    durationMin,
    (req.professional_id as string | null) ?? undefined,
    locationId,
    requestId,
  )
  return times.map((time) => ({ time, status: 'available' as const }))
}

export async function submitBookingRequest(
  _prevState: BookingRequestState,
  formData: FormData
): Promise<BookingRequestState> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const businessId         = formData.get('business_id') as string
  const patientName        = normalizePatientDisplayName((formData.get('patient_name') as string) ?? '')
  const patientPhone       = normalizeBrazilPhoneDigits(formData.get('patient_phone') as string)
  const preferredDate      = (formData.get('preferred_date') as string | null) ?? ''
  const preferredTime      = (formData.get('preferred_time') as string | null) ?? ''
  const serviceId          = (formData.get('service_id') as string | null) ?? ''
  const serviceName        = (formData.get('service_name') as string | null) ?? ''
  const serviceDurationMin = parseInt((formData.get('service_duration_min') as string | null) ?? '30') || 30
  const locationId         = (formData.get('location_id') as string | null) ?? ''
  const locationName       = (formData.get('location_name') as string | null) ?? ''
  const professionalId     = (formData.get('professional_id') as string | null) ?? ''
  const professionalName   = (formData.get('professional_name') as string | null) ?? ''
  const notes              = (formData.get('notes') as string | null) ?? ''
  const patientEmailRaw    = formData.get('patient_email') as string | undefined
  const patientBirthRaw    = formData.get('patient_birth_date') as string | undefined
  const patientConvenioRaw = formData.get('patient_convenio') as string | undefined

  const personProfileId = (formData.get('person_profile_id') as string | null)?.trim() || null

  const finalNotes = notes.trim()

  const emailCheck = validateOptionalPatientEmail(patientEmailRaw)
  if (!emailCheck.ok) return { error: emailCheck.error }
  const birthCheck = validateOptionalPatientBirthDate(patientBirthRaw)
  if (!birthCheck.ok) return { error: birthCheck.error }
  const convenioCheck = validateOptionalPatientConvenio(patientConvenioRaw)
  if (!convenioCheck.ok) return { error: convenioCheck.error }

  if (!patientName) return { error: 'Informe seu nome completo.' }
  if (!patientPhone || patientPhone.length < 12)
    return { error: 'Informe um telefone/WhatsApp válido com DDD (ex.: celular).' }

  const { data: businessRow } = await supabase
    .from('businesses')
    .select('account_status')
    .eq('id', businessId)
    .maybeSingle()
  if (!businessRow || !isBusinessPubliclyAvailable(businessRow.account_status)) {
    return { error: 'Este estabelecimento não está aceitando agendamentos no momento.' }
  }

  if (finalNotes.length > 200)
    return { error: 'A mensagem deve ter no máximo 200 caracteres.' }

  if (locationId && !isValidUuid(locationId))
    return { error: 'Unidade inválida. Selecione outra opção.' }

  // ── Server-side conflict check (race-condition guard) ────────────────────
  // Uses the public view — no PII, readable by all users (anon and authenticated).
  if (preferredDate && preferredTime) {
    if (isSlotStartInPastForDate(preferredDate, preferredTime, serviceDurationMin)) {
      return { error: 'Este horário já passou. Escolha um horário futuro.' }
    }

    const dayClosedBooking = await fetchApplicableClosedDateRow(supabase, {
      businessId,
      date: preferredDate,
      locationId: locationId || null,
      professionalIdForMatch:
        professionalId && isValidUuid(professionalId) ? professionalId : undefined,
    })
    if (dayClosedBooking) {
      return { error: 'Este dia não está disponível para agendamento. Escolha outra data.' }
    }

    const slotStart = timeToMins(preferredTime.slice(0, 5))
    const slotEnd   = slotStart + serviceDurationMin
    const conflictQuery = supabase
      .from('booking_slots_public')
      .select('preferred_time, service_duration_min')
      .eq('business_id', businessId)
      .eq('preferred_date', preferredDate)

    if (locationId) conflictQuery.or(`location_id.eq.${locationId},location_id.is.null`)
    else conflictQuery.is('location_id', null)

    const { data: existing } = professionalId
      ? await conflictQuery.eq('professional_id', professionalId)
      : await conflictQuery

    const hasConflict = (existing ?? []).some(
      (r: { preferred_time: string | null; service_duration_min: number | null }) => {
        const b = timeToMins(String(r.preferred_time).slice(0, 5))
        const bd = r.service_duration_min ?? 30
        return slotStart < b + bd && b < slotEnd
      }
    )
    if (hasConflict)
      return { error: 'Este horário não está mais disponível. Por favor, escolha outro horário.' }

    const blockedAdHoc = await isPreferredTimeBlockedByScheduleBlocks(supabase, {
      businessId,
      preferredDate,
      slotStart,
      slotEnd,
      locationId: locationId || null,
      professionalId: professionalId || null,
    })
    if (blockedAdHoc) {
      return { error: 'Este horário não está mais disponível. Por favor, escolha outro horário.' }
    }
  }

  // Check if business has auto-accept enabled (anon-accessible via public select policy)
  const { data: biz } = await supabase
    .from('businesses')
    .select('block_multiple_active_bookings, name')
    .eq('id', businessId)
    .single()

  const blockMultiple = biz?.block_multiple_active_bookings ?? true

  let autoAccept = false
  if (professionalId) {
    if (!isValidUuid(professionalId)) return { error: 'Profissional inválido.' }
    // Filtro explícito: sessão autenticada (ex.: dono) não deve burlar a vitrine pública via RLS de owner.
    const { data: prof } = await supabase
      .from('business_professionals')
      .select('auto_accept_requests')
      .eq('id', professionalId)
      .eq('business_id', businessId)
      .eq('is_active', true)
      .eq('show_on_public_page', true)
      .is('deleted_at', null)
      .maybeSingle()
    if (!prof) return { error: 'Profissional não disponível para agendamento.' }
    autoAccept = resolveAutoAcceptRequests(prof.auto_accept_requests)
  }

  if (serviceId) {
    if (!isValidUuid(serviceId)) return { error: 'Serviço inválido.' }
    const { data: publicService } = await onlyPublicBookableServices(
      supabase
        .from('business_services')
        .select('id')
        .eq('id', serviceId)
        .eq('business_id', businessId),
    ).maybeSingle()
    if (!publicService) return { error: 'Serviço não disponível para agendamento.' }
  }

  // ── Duplicate active booking check ──────────────────────────────────────────
  // Uses the admin client so it can bypass RLS (anon or auth users).
  if (blockMultiple) {
    const adminClient = createAdminClient()
    const isDuplicate = await hasDuplicateActiveBooking(adminClient, {
      businessId,
      professionalId: professionalId || null,
      isLoggedIn: !!user,
      patientName,
      patientPhone,
      personProfileId,
    })

    if (isDuplicate) {
      return {
        error: 'Você já possui um agendamento ativo com este profissional. Entre em contato para mais informações.',
      }
    }
  }

  const guestContactFields = {
    patient_email:      emailCheck.value,
    patient_birth_date: birthCheck.value,
  }

  const convenioPayload = { patient_convenio: convenioCheck.value }

  const baseInsertPayload = {
    business_id:          businessId,
    user_id:              user?.id ?? null,
    patient_name:         patientName,
    patient_phone:        patientPhone,
    ...guestContactFields,
    ...convenioPayload,
    person_profile_id:    isValidUuid(personProfileId ?? '') ? personProfileId : null,
    preferred_date:       preferredDate || null,
    preferred_time:       preferredTime || null,
    service_id:           serviceId || null,
    service_name:         serviceName || null,
    service_duration_min: serviceDurationMin,
    professional_id:      professionalId || null,
    professional_name:    professionalName || null,
    notes:                finalNotes || null,
    status:               autoAccept ? 'scheduled' : 'pending',
    booking_source:       'public' as const,
  }

  const baseInsertPayloadNoGuestCols = {
    business_id:          businessId,
    user_id:              user?.id ?? null,
    patient_name:         patientName,
    patient_phone:        patientPhone,
    ...convenioPayload,
    person_profile_id:    isValidUuid(personProfileId ?? '') ? personProfileId : null,
    preferred_date:       preferredDate || null,
    preferred_time:       preferredTime || null,
    service_id:           serviceId || null,
    service_name:         serviceName || null,
    service_duration_min: serviceDurationMin,
    professional_id:      professionalId || null,
    professional_name:    professionalName || null,
    notes:                finalNotes || null,
    status:               autoAccept ? 'scheduled' : 'pending',
    booking_source:       'public' as const,
  }

  const locationInsertPayload = {
    ...baseInsertPayload,
    location_id:   locationId || null,
    location_name: locationName || null,
  }

  const locationInsertPayloadNoGuestCols = {
    ...baseInsertPayloadNoGuestCols,
    location_id:   locationId || null,
    location_name: locationName || null,
  }

  const isLocationColumnError = (msg: string) => /location_id|location_name/i.test(msg)
  const isGuestColumnError = (msg: string) => /patient_email|patient_birth_date/i.test(msg)

  let { error: dbError, data: insertedRow } = await supabase
    .from('booking_requests')
    .insert(locationInsertPayload)
    .select('id')
    .maybeSingle()

  if (dbError && /booking_source/i.test(dbError.message)) {
    const { booking_source: _drop, ...withoutSource } = locationInsertPayload
    const retrySource = await supabase
      .from('booking_requests')
      .insert(withoutSource)
      .select('id')
      .maybeSingle()
    dbError = retrySource.error
    insertedRow = retrySource.data ?? null
  }

  if (dbError && isLocationColumnError(dbError.message)) {
    const fallback = await supabase
      .from('booking_requests')
      .insert(baseInsertPayload)
      .select('id')
      .maybeSingle()
    dbError = fallback.error
    insertedRow = fallback.data ?? null
  }

  if (dbError && isGuestColumnError(dbError.message)) {
    const retry = await supabase
      .from('booking_requests')
      .insert(locationInsertPayloadNoGuestCols)
      .select('id')
      .maybeSingle()
    dbError = retry.error
    insertedRow = retry.data ?? null
    if (dbError && isLocationColumnError(dbError.message)) {
      const retryBase = await supabase
        .from('booking_requests')
        .insert(baseInsertPayloadNoGuestCols)
        .select('id')
        .maybeSingle()
      dbError = retryBase.error
      insertedRow = retryBase.data ?? null
    }
  }

  if (dbError && isLocationColumnError(dbError.message)) {
    const retryBase = await supabase
      .from('booking_requests')
      .insert(baseInsertPayloadNoGuestCols)
      .select('id')
      .maybeSingle()
    dbError = retryBase.error
    insertedRow = retryBase.data ?? null
  }

  if (dbError) {
    return { error: `Erro ao enviar solicitação: ${dbError.message}` }
  }

  // ── Booking automation: notificação WhatsApp nativa ─
  // Wrapped in try-catch so notification failures never block booking success.
  const bookingRequestId = (insertedRow as { id?: string } | null)?.id ?? null
  try {
    await notifyBookingRequestAfterInsert({
      businessId,
      businessName: (biz?.name as string | undefined)?.trim() ?? null,
      bookingRequestId,
      autoAccept,
      userId:              user?.id ?? null,
      patientName,
      patientPhone,
      patientEmail:      emailCheck.value,
      patientBirthDate:  birthCheck.value,
      patientConvenio:   convenioCheck.value,
      notes:             finalNotes || null,
      serviceId:         serviceId || null,
      serviceName:       serviceName || null,
      serviceDurationMin,
      professionalId:    professionalId || null,
      professionalName:  professionalName || null,
      locationId:        locationId || null,
      locationName:      locationName || null,
      preferredDate:     preferredDate || null,
      preferredTime:     preferredTime || null,
    })
  } catch {
    // Notification failure must not fail the booking — booking is already persisted.
  }

  // Upsert data-sharing consent — grants the business access to this user's PII.
  // Re-booking after a prior revocation implicitly re-grants consent.
  if (user) {
    await supabase
      .from('booking_data_consents')
      .upsert(
        { user_id: user.id, business_id: businessId, revoked_at: null },
        { onConflict: 'user_id,business_id' }
      )
  }

  if (bookingRequestId) {
    try {
      const linked = await ensurePublicBookingBusinessPatientLinked(
        bookingRequestId,
        businessId,
        patientPhone,
        patientName,
      )
      if (linked) {
        const {
          recordPatientActivityEvent,
          summaryBookingCreated,
          summaryPatientRegistered,
        } = await import('@/lib/patients/patient-activity-log')
        if (linked.created) {
          void recordPatientActivityEvent({
            businessId,
            businessPatientId: linked.id,
            eventType: 'patient_registered',
            summary: summaryPatientRegistered('booking'),
            actorKind: 'public_patient',
            actorUserId: user?.id ?? null,
            bookingRequestId,
            metadata: { register_source: 'booking', source: 'public' },
          })
        }
        void recordPatientActivityEvent({
          businessId,
          businessPatientId: linked.id,
          eventType: 'booking_created',
          summary: summaryBookingCreated('public'),
          actorKind: 'public_patient',
          actorUserId: user?.id ?? null,
          bookingRequestId,
          metadata: { source: 'public' },
        })
      }
      await syncPublicBookingPatientCity({
        businessId,
        bookingId: bookingRequestId,
        patientName,
        patientPhone,
        cityFromForm: (formData.get('patient_city') as string | null) ?? '',
        personProfileId: isValidUuid(personProfileId ?? '') ? personProfileId : null,
      })
    } catch {
      // Não bloqueia o pedido se o vínculo/cidade falhar.
    }
  }

  revalidateBookingNotificationSurfaces(businessId)
  return { success: true, name: patientName.split(' ')[0], autoAccepted: autoAccept }
}

export type BookingRequestNotification = {
  id: string
  patientName: string
  patientPhone: string
  preferredDate: string | null
  preferredTime: string | null
  serviceName: string | null
  locationName: string | null
  professionalId: string | null
  professionalName: string | null
  status: 'pending' | 'contacted'
  createdAt: string
}

const BOOKING_NOTIFICATION_LIMIT = 15

function mapBookingNotificationRow(row: {
  id: string
  patient_name: string
  patient_phone: string
  preferred_date: string | null
  preferred_time: string | null
  service_name: string | null
  location_name: string | null
  professional_id: string | null
  professional_name: string | null
  status: string
  created_at: string
}): BookingRequestNotification {
  return {
    id: row.id,
    patientName: row.patient_name,
    patientPhone: row.patient_phone,
    preferredDate: row.preferred_date,
    preferredTime: row.preferred_time,
    serviceName: row.service_name,
    locationName: row.location_name,
    professionalId: row.professional_id,
    professionalName: row.professional_name,
    status: row.status === 'contacted' ? 'contacted' : 'pending',
    createdAt: row.created_at,
  }
}

/**
 * Solicitações abertas (pending/contacted) para o sino de notificações.
 * Escopo por profissional vinculado, secretariado ou equipe (dono vê todas, rotuladas por profissional).
 */
export async function getOpenBookingRequestNotifications(): Promise<BookingRequestNotification[]> {
  const { getPDashboardOperationalScope } = await import('@/lib/dashboard/p-dashboard-operational-scope')
  const operational = await getPDashboardOperationalScope()
  if (!operational) return []

  const { scope, dataScope } = operational
  const supabase = await createClient()
  const select =
    'id, patient_name, patient_phone, preferred_date, preferred_time, service_name, location_name, professional_id, professional_name, status, created_at'

  let query = supabase
    .from('booking_requests')
    .select(select)
    .eq('business_id', scope.businessId)
    .in('status', ['pending', 'contacted'])
    .order('created_at', { ascending: false })
    .limit(BOOKING_NOTIFICATION_LIMIT)

  query = applyCheckInPageScope(query, {
    professionalId: dataScope.professionalId,
    professionalIds: dataScope.professionalIds,
    locationIds: dataScope.locationIds,
  }) as typeof query

  const { data, error } = await query
  if (error) return []

  return (data ?? []).map((row) =>
    mapBookingNotificationRow(row as Parameters<typeof mapBookingNotificationRow>[0]),
  )
}

// ── Home dashboard: today's bookings ─────────────────────────────────────────

export type TodayBooking = {
  id: string
  patient_name: string
  patient_phone: string
  business_patient_id: string | null
  preferred_date: string | null
  preferred_time: string | null
  service_name: string | null
  professional_id: string | null
  professional_name: string | null
  status: 'pending' | 'contacted' | 'scheduled' | 'cancelled' | 'done' | 'late'
  checked_in_at: string | null
  session_started_at: string | null
  session_ended_at: string | null
  session_paused_at: string | null
  session_pause_accumulated_seconds: number
  pre_attendance_ready_at: string | null
  pre_attendance_ready_by: string | null
  session_controller_user_id: string | null
  session_controller_at: string | null
}

const CHECK_IN_PAGE_SELECT =
  'id, patient_name, patient_phone, business_patient_id, preferred_date, preferred_time, service_name, professional_id, professional_name, status, checked_in_at, session_started_at, session_ended_at, session_paused_at, session_pause_accumulated_seconds, pre_attendance_ready_at, pre_attendance_ready_by, session_controller_user_id, session_controller_at'

type CheckInPageQueryOpts = {
  /** Ignorado se enviado — businessId vem só da sessão. */
  businessId?: string
  professionalId?: string
  /** Secretariado: vários profissionais assistidos. */
  professionalIds?: string[]
  locationIds?: string[]
}

export type PDashboardNavCountsScope = CheckInPageQueryOpts

function applyCheckInPageScope<Q>(
  query: Q,
  opts: Pick<CheckInPageQueryOpts, 'professionalId' | 'professionalIds' | 'locationIds'>,
): Q {
  return applyBookingRequestsListScope(query, opts)
}

function mapCheckInPageRow(row: Record<string, unknown>): TodayBooking {
  return {
    id: row.id as string,
    patient_name: row.patient_name as string,
    patient_phone: String(row.patient_phone ?? ''),
    business_patient_id: (row.business_patient_id as string | null) ?? null,
    preferred_date: (row.preferred_date as string | null) ?? null,
    preferred_time: (row.preferred_time as string | null) ?? null,
    service_name: (row.service_name as string | null) ?? null,
    professional_id: (row.professional_id as string | null) ?? null,
    professional_name: (row.professional_name as string | null) ?? null,
    status: row.status as TodayBooking['status'],
    checked_in_at: (row.checked_in_at as string | null) ?? null,
    session_started_at: (row.session_started_at as string | null) ?? null,
    session_ended_at: (row.session_ended_at as string | null) ?? null,
    session_paused_at: (row.session_paused_at as string | null) ?? null,
    session_pause_accumulated_seconds:
      typeof row.session_pause_accumulated_seconds === 'number'
        ? row.session_pause_accumulated_seconds
        : 0,
    pre_attendance_ready_at: (row.pre_attendance_ready_at as string | null) ?? null,
    pre_attendance_ready_by: (row.pre_attendance_ready_by as string | null) ?? null,
    session_controller_user_id: (row.session_controller_user_id as string | null) ?? null,
    session_controller_at: (row.session_controller_at as string | null) ?? null,
  }
}

/** Sala de espera + consultas de hoje elegíveis para check-in (página /p/dashboard/check-in). */
export async function getCheckInPageBookings(opts?: CheckInPageQueryOpts): Promise<TodayBooking[]> {
  const auth = await resolveBookingListAuth({
    professionalId: opts?.professionalId,
    professionalIds: opts?.professionalIds,
    locationIds: opts?.locationIds,
  })
  if (!auth) return []

  const { businessId, listScope: scope } = auth
  const supabase = await createClient()
  const today = getTodayDateSaoPaulo()

  const waitingQuery = applyCheckInPageScope(
    supabase
      .from('booking_requests')
      .select(CHECK_IN_PAGE_SELECT)
      .eq('business_id', businessId)
      .not('checked_in_at', 'is', null)
      .is('session_started_at', null)
      .neq('status', 'cancelled')
      .order('checked_in_at', { ascending: true }),
    scope,
  )

  const todayQuery = applyCheckInPageScope(
    supabase
      .from('booking_requests')
      .select(CHECK_IN_PAGE_SELECT)
      .eq('business_id', businessId)
      .eq('preferred_date', today)
      .in('status', ['scheduled', 'late'])
      .is('checked_in_at', null)
      .is('session_started_at', null)
      .order('preferred_time', { ascending: true }),
    scope,
  )

  const [waitingRes, todayRes] = await Promise.all([waitingQuery, todayQuery])

  if (isMissingCheckedInAtColumn(waitingRes.error) || isMissingCheckedInAtColumn(todayRes.error)) {
    const legacyTodayQuery = applyCheckInPageScope(
      supabase
        .from('booking_requests')
        .select(
          'id, patient_name, preferred_date, preferred_time, service_name, professional_id, professional_name, status, session_started_at, session_ended_at',
        )
        .eq('business_id', businessId)
        .eq('preferred_date', today)
        .in('status', ['scheduled', 'late'])
        .is('session_started_at', null)
        .order('preferred_time', { ascending: true }),
      scope,
    )
    const { data: legacyToday } = await legacyTodayQuery
    return (legacyToday ?? []).map((row) => ({
      ...mapCheckInPageRow(row as Record<string, unknown>),
      checked_in_at: null,
    }))
  }

  const byId = new Map<string, TodayBooking>()
  for (const row of waitingRes.data ?? []) {
    byId.set(row.id as string, mapCheckInPageRow(row as Record<string, unknown>))
  }
  for (const row of todayRes.data ?? []) {
    const id = row.id as string
    if (!byId.has(id)) {
      byId.set(id, mapCheckInPageRow(row as Record<string, unknown>))
    }
  }

  return Array.from(byId.values())
}

/** Pacientes com check-in feito aguardando atendimento — badge do menu lateral. */
export async function getWaitingCheckInCount(opts?: CheckInPageQueryOpts): Promise<number> {
  const auth = await resolveBookingListAuth({
    professionalId: opts?.professionalId,
    professionalIds: opts?.professionalIds,
    locationIds: opts?.locationIds,
  })
  if (!auth) return 0

  const { businessId, listScope: scope } = auth
  const supabase = await createClient()

  const query = applyCheckInPageScope(
    supabase
      .from('booking_requests')
      .select('id', { count: 'exact', head: true })
      .eq('business_id', businessId)
      .not('checked_in_at', 'is', null)
      .is('session_started_at', null)
      .neq('status', 'cancelled'),
    scope,
  )

  const { count, error } = await query
  if (error) {
    if (isMissingCheckedInAtColumn(error)) return 0
    return 0
  }
  return count ?? 0
}

export async function getTodayBookings(opts?: PDashboardNavCountsScope): Promise<TodayBooking[]> {
  const auth = await resolveBookingListAuth({
    professionalId: opts?.professionalId,
    professionalIds: opts?.professionalIds,
    locationIds: opts?.locationIds,
  })
  if (!auth) return []

  const { businessId, listScope: scope } = auth
  const supabase = await createClient()
  const today = getTodayDateSaoPaulo()

  const query = applyCheckInPageScope(
    supabase
      .from('booking_requests')
      .select('id, patient_name, patient_phone, business_patient_id, preferred_date, preferred_time, service_name, professional_id, professional_name, status, checked_in_at, session_started_at, session_ended_at')
      .eq('business_id', businessId)
      .eq('preferred_date', today)
      .order('preferred_time', { ascending: true }),
    scope,
  )

  const { data, error } = await query

  if (isMissingCheckedInAtColumn(error)) {
    const legacyQuery = applyCheckInPageScope(
      supabase
        .from('booking_requests')
        .select('id, patient_name, patient_phone, business_patient_id, preferred_date, preferred_time, service_name, professional_id, professional_name, status, session_started_at, session_ended_at')
        .eq('business_id', businessId)
        .eq('preferred_date', today)
        .order('preferred_time', { ascending: true }),
      scope,
    )
    const { data: legacyData } = await legacyQuery
    return (legacyData ?? []).map((row) => ({
      ...mapCheckInPageRow(row as Record<string, unknown>),
      checked_in_at: null,
    }))
  }

  return (data ?? []).map((row) => mapCheckInPageRow(row as Record<string, unknown>))
}

export type UpcomingScheduledCounts = {
  total: number
  byProfessionalId: Record<string, number>
}

/** Consultas confirmadas (scheduled) com data ≥ hoje — total à frente na agenda. */
export async function getUpcomingScheduledCounts(opts?: {
  /** Ignorado — businessId vem da sessão. */
  businessId?: string
  professionalId?: string
}): Promise<UpcomingScheduledCounts> {
  const auth = await resolveBookingListAuth({
    professionalId: opts?.professionalId,
  })
  if (!auth) return { total: 0, byProfessionalId: {} }

  const { businessId, listScope } = auth
  const supabase = await createClient()
  const today = getTodayDateSaoPaulo()

  const query = applyCheckInPageScope(
    supabase
      .from('booking_requests')
      .select('professional_id')
      .eq('business_id', businessId)
      .eq('status', 'scheduled')
      .gte('preferred_date', today),
    listScope,
  )

  const { data, error } = await query
  if (error) return { total: 0, byProfessionalId: {} }

  const rows = data ?? []
  const byProfessionalId: Record<string, number> = {}
  for (const row of rows) {
    const pid = row.professional_id as string | null
    if (pid) {
      byProfessionalId[pid] = (byProfessionalId[pid] ?? 0) + 1
    }
  }

  const scopedProfessionalId = listScope.professionalId
  const total = scopedProfessionalId
    ? (byProfessionalId[scopedProfessionalId] ?? 0)
    : rows.length

  return { total, byProfessionalId }
}

/** Contagem leve para badge na home (pending + contacted). Falha silenciosa → 0. */
export async function getPendingBookingRequestsCount(opts?: {
  /** Ignorado — businessId vem da sessão. */
  businessId?: string
  professionalId?: string
  professionalIds?: string[]
  locationIds?: string[]
}): Promise<number> {
  const auth = await resolveBookingListAuth({
    professionalId: opts?.professionalId,
    professionalIds: opts?.professionalIds,
    locationIds: opts?.locationIds,
  })
  if (!auth) return 0

  const { businessId, listScope } = auth
  const supabase = await createClient()

  const query = applyCheckInPageScope(
    supabase
      .from('booking_requests')
      .select('id', { count: 'exact', head: true })
      .eq('business_id', businessId)
      .in('status', ['pending', 'contacted']),
    listScope,
  )

  const { count, error } = await query
  if (error) return 0
  return count ?? 0
}

// ── Dashboard: list & manage requests ────────────────────────────────────────

export type BookingRequest = {
  id: string
  business_id: string
  user_id: string | null
  patient_name: string
  patient_phone: string
  /** false = paciente sem telefone (fluxo interno). */
  contact_phone_available?: boolean | null
  person_profile_id: string | null
  business_patient_id: string | null
  preferred_date: string | null
  preferred_time: string | null
  service_id: string | null
  service_name: string | null
  service_duration_min: number | null
  location_id: string | null
  location_name: string | null
  professional_id: string | null
  professional_name: string | null
  notes: string | null
  /** Convênio informado no agendamento (texto livre). */
  patient_convenio: string | null
  status: 'pending' | 'contacted' | 'scheduled' | 'cancelled' | 'done' | 'late'
  /** Origem: public (link), dashboard_scheduled (manual), walk_in (avulso). NULL = legado. */
  booking_source?: 'public' | 'dashboard_scheduled' | 'walk_in' | null
  created_at: string
  checked_in_at: string | null
  session_started_at: string | null
  session_ended_at: string | null
  session_paused_at: string | null
  session_pause_accumulated_seconds: number
  pre_attendance_ready_at: string | null
  pre_attendance_ready_by: string | null
  session_controller_user_id: string | null
  session_controller_at: string | null
  billing_was_charged: boolean | null
  billing_amount_cents: number | null
  billing_payment_method: BillingPaymentMethod | null
  billing_card_installments: number | null
  billing_payment_splits: unknown
  billing_notes: string | null
  billing_updated_at: string | null
  // Profile fields fetched from user_profiles when consent is active
  patient_birth_date: string | null
  patient_address_cep: string | null
  patient_address_logradouro: string | null
  patient_address_numero: string | null
  patient_address_complemento: string | null
  patient_address_bairro: string | null
  patient_address_cidade: string | null
  patient_address_estado: string | null
  /** Último envio de confirmação (booking_accepted) ao paciente falhou — ver logs WhatsApp. */
  confirmation_whatsapp_failed?: boolean
}

export async function getBookingRequests(opts?: {
  /** Ignorado — businessId vem da sessão. */
  businessId?: string
  professionalId?: string
  /** Filtra por unidades (ex.: secretariado com acesso parcial). */
  locationIds?: string[]
  /**
   * Quando true, pagina além do limite default do PostgREST (~1000 linhas).
   * Usar em listagens que precisam do histórico completo (ex.: pacientes arquivados).
   */
  paginateAll?: boolean
}): Promise<BookingRequest[]> {
  const auth = await resolveBookingListAuth({
    professionalId: opts?.professionalId,
    locationIds: opts?.locationIds,
  })
  if (!auth) return []

  const { businessId, listScope } = auth
  const supabase = await createClient()

  const buildScoped = (select: string) =>
    applyBookingRequestsListScope(
      supabase
        .from('booking_requests')
        .select(select)
        .eq('business_id', businessId)
        .order('created_at', { ascending: false }),
      listScope,
    )

  const { rows, includeCheckedIn } = opts?.paginateAll
    ? await runBookingListQueryPaged(
        (select, from, to) =>
          buildScoped(select).range(from, to) as unknown as BookingListQueryBuilder,
        'full',
      )
    : await runBookingListQuery(
        (select) => buildScoped(select) as unknown as BookingListQueryBuilder,
      )

  return enrichBookingRequestsWithConfirmationStatus(
    rows.map((row) => mapBookingListRow(businessId, row, includeCheckedIn)),
  )
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/

function isValidIsoDateString(s: string): boolean {
  if (!ISO_DATE_RE.test(s)) return false
  const [y, m, d] = s.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d
}

/**
 * Lista solicitações cuja preferred_date está em [dateFrom, dateTo] (inclusive).
 * Valida intervalo no servidor; intervalos inválidos ou amplos demais retornam [].
 */
export async function getBookingRequestsInDateRange(opts: {
  /** Ignorado — businessId vem da sessão. */
  businessId?: string
  professionalId?: string
  /** Secretariado: vários profissionais assistidos. */
  professionalIds?: string[]
  locationIds?: string[]
  dateFrom: string
  dateTo: string
  /** Se omitido, todos os status exceto cancelled. */
  statuses?: BookingRequest['status'][] | null
  /** Perfil de colunas — default agenda (sem billing). */
  listProfile?: BookingListProfile
  /** Enrichment de WhatsApp só quando a UI usa confirmation_whatsapp_failed. */
  includeConfirmationStatus?: boolean
  /**
   * Quando true, pagina além do limite default do PostgREST (~1000 linhas).
   * Necessário em Meus Pacientes para lastBooking/totalBookings corretos.
   */
  paginateAll?: boolean
}): Promise<BookingRequest[]> {
  const perfCtx: Record<string, unknown> = {
    listProfile: opts.listProfile ?? 'agenda',
    paginateAll: Boolean(opts.paginateAll),
  }

  return instrumentServerAction(
    'getBookingRequestsInDateRange',
    async () => {
      const {
        dateFrom,
        dateTo,
        statuses,
        listProfile = 'agenda',
        includeConfirmationStatus = false,
        paginateAll = false,
      } = opts
      if (!isValidIsoDateString(dateFrom) || !isValidIsoDateString(dateTo)) return []
      if (dateFrom > dateTo) return []

      const fromParts = dateFrom.split('-').map(Number)
      const toParts = dateTo.split('-').map(Number)
      const fromUtc = Date.UTC(fromParts[0], fromParts[1] - 1, fromParts[2])
      const toUtc = Date.UTC(toParts[0], toParts[1] - 1, toParts[2])
      const spanDays = Math.floor((toUtc - fromUtc) / 86_400_000) + 1
      if (spanDays < 1 || spanDays > BOOKING_REQUESTS_DATE_RANGE_MAX_DAYS) return []

      perfCtx.dateFrom = dateFrom
      perfCtx.dateTo = dateTo
      perfCtx.spanDays = spanDays
      perfCtx.listProfile = listProfile

      const authStarted = performance.now()
      const auth = await resolveBookingListAuth({
        professionalId: opts.professionalId,
        professionalIds: opts.professionalIds,
        locationIds: opts.locationIds,
      })
      perfCtx.authMs = Math.round(performance.now() - authStarted)
      if (!auth) return []

      const { businessId, listScope: scope } = auth
      const supabase = await createClient()
      const user = await getServerUser()
      const callerId = user?.id
      if (!callerId) return []

      perfCtx.businessId = businessId
      perfCtx.professionalCount = scope.professionalIds?.length ?? (scope.professionalId ? 1 : 0)
      perfCtx.locationCount = scope.locationIds?.length ?? 0

      const statusList =
        statuses ??
        (['pending', 'contacted', 'scheduled', 'done', 'late'] as BookingRequest['status'][])

      const flightKey = [
        'getBookingRequestsInDateRange',
        callerId,
        businessId,
        dateFrom,
        dateTo,
        listProfile,
        statusList.join(','),
        scope.professionalId ?? '',
        [...(scope.professionalIds ?? [])].sort().join(','),
        [...(scope.locationIds ?? [])].sort().join(','),
        includeConfirmationStatus ? '1' : '0',
        paginateAll ? 'all' : 'page1',
      ].join('|')

      const joinedInflight = hasSingleflight(flightKey)
      perfCtx.joinedInflight = joinedInflight
      perfCtx.singleflightSize = singleflightSize()

      const queryContext = () => ({
        businessId,
        dateFrom,
        dateTo,
        spanDays,
        listProfile,
        joinedInflight,
        paginateAll,
        professionalCount: perfCtx.professionalCount,
        locationCount: perfCtx.locationCount,
      })

      const buildScopedQuery = (select: string) =>
        applyCheckInPageScope(
          supabase
            .from('booking_requests')
            .select(select)
            .eq('business_id', businessId)
            .gte('preferred_date', dateFrom)
            .lte('preferred_date', dateTo)
            .in('status', statusList)
            .order('preferred_date', { ascending: true })
            .order('preferred_time', { ascending: true, nullsFirst: false }),
          scope,
        )

      const load = () =>
        singleflight(flightKey, async () => {
          const queryStarted = performance.now()
          const { rows, includeCheckedIn } = await instrumentSupabaseQuery(
            'select',
            'booking_requests',
            () =>
              paginateAll
                ? runBookingListQueryPaged(
                    (select, from, to) =>
                      buildScopedQuery(select).range(from, to) as unknown as BookingListQueryBuilder,
                    listProfile,
                  )
                : runBookingListQuery(
                    (select) => buildScopedQuery(select) as unknown as BookingListQueryBuilder,
                    listProfile,
                  ),
            { context: queryContext },
          )
          perfCtx.queryMs = Math.round(performance.now() - queryStarted)
          perfCtx.rowCount = rows.length

          const mapStarted = performance.now()
          const mapped = rows.map((row) => mapBookingListRow(businessId, row, includeCheckedIn))
          perfCtx.mapMs = Math.round(performance.now() - mapStarted)

          if (!includeConfirmationStatus) {
            perfCtx.enrichMs = 0
            return mapped.map((b) => ({ ...b, confirmation_whatsapp_failed: false }))
          }

          const enrichStarted = performance.now()
          const enriched = await enrichBookingRequestsWithConfirmationStatus(mapped)
          perfCtx.enrichMs = Math.round(performance.now() - enrichStarted)
          return enriched
        })

      const waitStarted = performance.now()
      try {
        // Paginação completa pode precisar de várias round-trips; dá mais folga.
        const timeoutMs = paginateAll
          ? Math.max(BOOKING_LIST_FETCH_TIMEOUT_MS, 45_000)
          : BOOKING_LIST_FETCH_TIMEOUT_MS
        const result = await withTimeout(
          load(),
          timeoutMs,
          'getBookingRequestsInDateRange',
        )
        perfCtx.waitMs = Math.round(performance.now() - waitStarted)
        perfCtx.rowCount = result.length
        perfCtx.outcome = joinedInflight ? 'ok_shared' : 'ok'
        return result
      } catch (err) {
        if (err instanceof TimeoutError) {
          // Sem log extra: o instrumentServerAction já emite slow_request com este context.
          perfCtx.waitMs = Math.round(performance.now() - waitStarted)
          perfCtx.outcome = 'timeout'
          perfCtx.timeoutMs = paginateAll
            ? Math.max(BOOKING_LIST_FETCH_TIMEOUT_MS, 45_000)
            : BOOKING_LIST_FETCH_TIMEOUT_MS
          return []
        }
        perfCtx.outcome = 'error'
        throw err
      }
    },
    { context: () => perfCtx },
  )
}

const BOOKING_STATUS_GUARD_MESSAGE: Partial<Record<BookingRequest['status'], string>> = {
  scheduled: 'Não foi possível aceitar o agendamento.',
  cancelled: 'Não foi possível cancelar o agendamento.',
  contacted: 'Não foi possível marcar o agendamento como contatado.',
  done: 'Não foi possível marcar o agendamento como concluído.',
  late: 'Não foi possível marcar o agendamento como atrasado.',
  pending: 'Não foi possível marcar o agendamento como pendente.',
}

export async function updateBookingRequestStatus(
  id: string,
  status: BookingRequest['status']
): Promise<{ error?: string }> {
  const supabase = await createClient()
  const ctx = await resolveCallerCtx()
  if (!ctx) return { error: 'Negócio não encontrado.' }

  let selectQuery = supabase
    .from('booking_requests')
    .select(
      'id, business_id, user_id, patient_name, patient_phone, preferred_date, preferred_time, service_id, service_name, service_duration_min, location_id, location_name, professional_id, professional_name, notes, patient_convenio, status, business_patient_id'
    )
    .eq('id', id)
    .eq('business_id', ctx.businessId)
  selectQuery = scopeBookingRequestQuery(selectQuery, ctx)

  const { data: before, error: selErr } = await selectQuery.single()
  if (selErr || !before) return { error: selErr?.message ?? 'Solicitação não encontrada.' }

  let updateQuery = supabase
    .from('booking_requests')
    .update({ status })
    .eq('id', id)
    .eq('business_id', ctx.businessId)
  updateQuery = scopeBookingRequestQuery(updateQuery, ctx)

  const emptyUpdateMessage = BOOKING_STATUS_GUARD_MESSAGE[status] ?? null

  if (emptyUpdateMessage) {
    const updated = await requireUpdatedRowId(updateQuery, emptyUpdateMessage)
    if (updated.error) return updated
  } else {
    const { error } = await updateQuery
    if (error) {
      console.error('[updateBookingStatus]', error.message)
      return { error: 'Não foi possível atualizar o status. Tente novamente.' }
    }
  }

  const row = before as Record<string, unknown>
  const fromStatus = String(row.status ?? '')
  if (fromStatus !== status) {
    let patientId = (row.business_patient_id as string | null) ?? null
    if (!patientId) {
      patientId = await ensureBookingBusinessPatientLinkedForBusiness(
        id,
        ctx.businessId,
        String(row.patient_phone ?? ''),
        String(row.patient_name ?? ''),
      )
    }
    if (patientId) {
      const {
        data: { user: actor },
      } = await supabase.auth.getUser()
      const { recordPatientActivityEvent, summaryBookingStatusChanged } = await import(
        '@/lib/patients/patient-activity-log'
      )
      void recordPatientActivityEvent({
        businessId: ctx.businessId,
        businessPatientId: patientId,
        eventType: 'booking_status_changed',
        summary: summaryBookingStatusChanged(fromStatus, status),
        actorKind: 'user',
        actorUserId: actor?.id ?? null,
        bookingRequestId: id,
        metadata: { from_status: fromStatus, to_status: status },
      })
    }
  }
  if (
    status === 'scheduled' &&
    (row.status === 'pending' || row.status === 'contacted')
  ) {
    const { sendBookingPushFireAndForget } = await import('@/lib/push/send-booking-push')
    sendBookingPushFireAndForget({
      event: 'booking_accepted',
      businessId: ctx.businessId,
      professionalId: (row.professional_id as string | null) ?? null,
      locationId: (row.location_id as string | null) ?? null,
      patientName: String(row.patient_name ?? ''),
      preferredDate: (row.preferred_date as string | null) ?? null,
      preferredTime: (row.preferred_time as string | null) ?? null,
      bookingId: String(row.id ?? id),
      serviceName: (row.service_name as string | null) ?? null,
    })
    routeBookingWebhookOrNative(
      ctx.businessId,
      await bookingPayloadFromBookingRow(row, 'booking_accepted', { bookingStatus: 'scheduled' }),
    )
  }

  if (status === 'cancelled' && row.status !== 'cancelled') {
    routeBookingWebhookOrNative(
      ctx.businessId,
      await bookingPayloadFromBookingRow(row, 'booking_cancelled', { bookingStatus: 'cancelled' }),
    )
  }

  if (status === 'scheduled') {
    await completeActiveRecallsForPatient({
      businessId: ctx.businessId,
      patientPhone: String(row.patient_phone ?? ''),
      professionalId: (row.professional_id as string | null) ?? null,
    })
  }

  revalidateBookingNotificationSurfaces(ctx.businessId)
  return {}
}

export async function saveConsultationBilling(
  id: string,
  billing: ConsultationBillingInput,
): Promise<{ error?: string }> {
  const msg = validateConsultationBilling(billing)
  if (msg) return { error: msg }

  const supabase = await createClient()
  const ctx = await resolveCallerCtx()
  if (!ctx) return { error: 'Negócio não encontrado.' }

  const { requireBusinessOwnerPlanFeature } = await import('@/lib/plans/plan-gates')
  const gate = await requireBusinessOwnerPlanFeature(ctx.businessId, 'financeiro_basico', 'update')
  if ('error' in gate) return { error: gate.error }

  let selectQuery = supabase
    .from('booking_requests')
    .select('id, status')
    .eq('id', id)
    .eq('business_id', ctx.businessId)
  selectQuery = scopeBookingRequestQuery(selectQuery, ctx)

  const { data: existing, error: selErr } = await selectQuery.single()
  if (selErr || !existing) return { error: selErr?.message ?? 'Solicitação não encontrada.' }

  const { canSaveConsultationBilling } = await import('@/lib/consultation-billing')
  if (!canSaveConsultationBilling(existing.status)) {
    return { error: 'A cobrança não pode ser registrada para esta consulta.' }
  }

  const billingFields = inputToConsultationBilling(billing)
  let updateQuery = supabase
    .from('booking_requests')
    .update(billingFields)
    .eq('id', id)
    .eq('business_id', ctx.businessId)
  updateQuery = scopeBookingRequestQuery(updateQuery, ctx)

  const { error } = await updateQuery
  if (error) {
    console.error('[updateConsultationBilling]', error.message)
    return { error: 'Não foi possível salvar a cobrança. Tente novamente.' }
  }

  revalidateConsultationBillingSurfaces(ctx.businessId)
  return {}
}

/** Marca a solicitação como concluída e grava dados de cobrança em um único update. */
export async function markBookingDoneWithBilling(
  id: string,
  billing: ConsultationBillingInput,
  recall?: { intervalMonths: ReturnReminderIntervalMonths | null },
): Promise<{ error?: string }> {
  const msg = validateConsultationBilling(billing)
  if (msg) return { error: msg }

  const supabase = await createClient()
  const ctx = await resolveCallerCtx()
  if (!ctx) return { error: 'Negócio não encontrado.' }

  let selectQuery = supabase
    .from('booking_requests')
    .select(
      'id, patient_phone, professional_id, preferred_date, preferred_time, session_started_at, checked_in_at',
    )
    .eq('id', id)
    .eq('business_id', ctx.businessId)
  selectQuery = scopeBookingRequestQuery(selectQuery, ctx)

  const { data: before, error: selErr } = await selectQuery.single()
  if (selErr || !before) {
    if (selErr) console.error('[markBookingDoneWithBilling] select', selErr.message)
    return { error: 'Solicitação não encontrada.' }
  }

  const billingFields = inputToConsultationBilling(billing)
  const endedAt = new Date().toISOString()
  const updatePayload: Record<string, unknown> = {
    status: 'done',
    session_ended_at: endedAt,
    ...billingFields,
  }
  applyAgendaSlotIfMissing(before, endedAt, updatePayload)

  let updateQuery = supabase
    .from('booking_requests')
    .update(updatePayload)
    .eq('id', id)
    .eq('business_id', ctx.businessId)
  updateQuery = scopeBookingRequestQuery(updateQuery, ctx)

  const { error } = await updateQuery
  if (error) {
    console.error('[markBookingDoneWithBilling]', error.message)
    return { error: 'Não foi possível concluir a consulta. Tente novamente.' }
  }

  await completeRecallsAfterConsultationDone(ctx, before)

  const { finalizeEncounterSnapshots: finalizeSnapshotsDone } = await import('@/lib/actions/prontuario-encounter')
  await finalizeSnapshotsDone(id)

  const { finalizeSessionClinicalRecords: finalizeSessionDone } = await import(
    '@/lib/clinical-documents/session-clinical-records'
  )
  await finalizeSessionDone(ctx, id)

  if (recall !== undefined) {
    const { upsertConsultationRecallFromCheckout } = await import('@/lib/actions/consultation-recalls')
    const recallRes = await upsertConsultationRecallFromCheckout({
      bookingRequestId: id,
      intervalMonths: recall.intervalMonths,
    })
    if (recallRes.error) {
      console.error('[markBookingDoneWithBilling] recall', recallRes.error)
    }
  }

  revalidateConsultationBillingSurfaces(ctx.businessId)
  revalidatePath('/b/dashboard/reports/retornos')
  revalidatePath('/p/dashboard/reports/retornos')
  return {}
}

export async function rescheduleBookingRequest(
  id: string,
  date: string,
  time: string,
  opts?: RescheduleBookingOptions,
): Promise<{ error?: string }> {
  const supabase = await createClient()
  const ctx = await resolveCallerCtx()
  if (!ctx) return { error: 'Negócio não encontrado.' }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { error: 'Data inválida.' }
  const timeHm = time.slice(0, 5)
  if (!isValidHmTime(timeHm)) {
    return { error: 'Informe um horário válido (ex.: 10:00 ou 10:20).' }
  }

  let selectQuery = supabase
    .from('booking_requests')
    .select(
      'id, business_id, user_id, patient_name, patient_phone, preferred_date, preferred_time, service_id, service_name, service_duration_min, location_id, location_name, professional_id, professional_name, notes, patient_convenio, status, business_patient_id',
    )
    .eq('id', id)
    .eq('business_id', ctx.businessId)
  selectQuery = scopeBookingRequestQuery(selectQuery, ctx)

  const { data: before, error: selErr } = await selectQuery.single()
  if (selErr || !before) return { error: 'Solicitação não encontrada.' }

  const rowGate = assertOperationalBookingRowAllowed(ctx, before)
  if (!rowGate.ok) return { error: rowGate.error }

  const professionalId = (before.professional_id as string | null) ?? null
  const finalLocationId =
    opts?.locationId && isValidUuid(opts.locationId)
      ? opts.locationId
      : ((before.location_id as string | null) ?? null)
  const finalServiceId =
    opts?.serviceId && isValidUuid(opts.serviceId)
      ? opts.serviceId
      : ((before.service_id as string | null) ?? null)

  const locGate = assertOperationalLocationAllowed(ctx, finalLocationId)
  if (!locGate.ok) return { error: locGate.error }

  if (ctx.isSecretariado && professionalId && finalLocationId) {
    const { secretariaConfiguredDayError } = await import(
      '@/lib/booking/secretaria-configured-day-guard'
    )
    const dayError = await secretariaConfiguredDayError({
      professionalId,
      locationId: finalLocationId,
      isoDate: date,
      locationName: (before.location_name as string | null) ?? null,
    })
    if (dayError) return { error: dayError }
  }

  const eligibleLocations = await resolveEligibleRescheduleLocations(
    supabase,
    ctx,
    professionalId,
    (before.location_id as string | null) ?? null,
  )
  if (
    finalLocationId &&
    eligibleLocations.length > 0 &&
    !eligibleLocations.some((location) => location.id === finalLocationId)
  ) {
    return { error: 'Unidade inválida para este profissional.' }
  }

  let finalServiceName = (before.service_name as string | null) ?? null
  let finalServiceDuration = (before.service_duration_min as number | null) ?? 30
  let finalLocationName = (before.location_name as string | null) ?? null

  if (finalServiceId) {
    const catalog = ctx.isSecretariado ? createAdminClient() : supabase
    const { data: serviceRow } = await catalog
      .from('business_services')
      .select('id, name, duration_min, is_active')
      .eq('business_id', ctx.businessId)
      .eq('id', finalServiceId)
      .maybeSingle()

    if (!serviceRow || !serviceRow.is_active) {
      return { error: 'Serviço inválido.' }
    }

    if (professionalId && isValidUuid(professionalId)) {
      const serviceLinks = await (
        await import('./professionals')
      ).getPublicProfessionalServiceLinks([professionalId])
      if (
        !isProfessionalLinkedToServiceAtLocation(
          professionalId,
          finalServiceId,
          finalLocationId,
          serviceLinks,
        )
      ) {
        return { error: 'Serviço indisponível nesta unidade.' }
      }
    }

    finalServiceName = serviceRow.name
    finalServiceDuration = serviceRow.duration_min ?? 30
  }

  if (finalLocationId) {
    const { data: locationRow } = await supabase
      .from('business_locations')
      .select('id, name, is_active')
      .eq('business_id', ctx.businessId)
      .eq('id', finalLocationId)
      .maybeSingle()
    if (!locationRow || !locationRow.is_active) {
      return { error: 'Unidade inválida.' }
    }
    finalLocationName = locationRow.name
  }

  if (isSlotStartInPastForDate(date, timeHm, finalServiceDuration)) {
    return { error: 'Este horário já passou. Escolha um horário futuro.' }
  }

  const availableSlots = await getAvailableSlots(
    ctx.businessId,
    date,
    finalServiceDuration,
    professionalId ?? undefined,
    finalLocationId ?? undefined,
    id,
  )
  const slotInGrid = availableSlots.includes(timeHm)

  if (!slotInGrid) {
    const slotStart = timeToMins(timeHm)
    const slotEnd = slotStart + finalServiceDuration

    const conflictQuery = supabase
      .from('booking_slots_public')
      .select('id, preferred_time, service_duration_min')
      .eq('business_id', ctx.businessId)
      .eq('preferred_date', date)
      .neq('id', id)

    if (finalLocationId) conflictQuery.or(`location_id.eq.${finalLocationId},location_id.is.null`)
    else conflictQuery.is('location_id', null)

    const { data: existing } = professionalId
      ? await conflictQuery.eq('professional_id', professionalId)
      : await conflictQuery

    const hasConflict = (existing ?? []).some(
      (row: { preferred_time: string | null; service_duration_min: number | null }) => {
        const bookedStart = timeToMins(String(row.preferred_time).slice(0, 5))
        const bookedDuration = row.service_duration_min ?? 30
        return slotStart < bookedStart + bookedDuration && bookedStart < slotEnd
      },
    )

    if (hasConflict) {
      return { error: 'Este horário não está mais disponível. Escolha outro horário.' }
    }

    const closedDay = await fetchApplicableClosedDateRow(supabase, {
      businessId: ctx.businessId,
      date,
      locationId: finalLocationId,
      professionalIdForMatch:
        professionalId && isValidUuid(professionalId) ? professionalId : undefined,
    })
    const blockedAdHoc = await isPreferredTimeBlockedByScheduleBlocks(supabase, {
      businessId: ctx.businessId,
      preferredDate: date,
      slotStart,
      slotEnd,
      locationId: finalLocationId,
      professionalId,
    })
    if ((closedDay || blockedAdHoc) && !opts?.confirmOverrideBlocked) {
      return {
        error:
          'Este dia ou horário está marcado como fechado ou bloqueado na agenda. Use o horário manual e confirme o registro fora da grade habitual.',
      }
    }
  }

  const updatePayload: Record<string, unknown> = {
    preferred_date: date,
    preferred_time: timeHm,
    status: 'scheduled',
    advance_reminder_24h_sent_for: null,
    advance_reminder_near_sent_for: null,
    service_id: finalServiceId,
    service_name: finalServiceName,
    service_duration_min: finalServiceDuration,
    location_id: finalLocationId,
    location_name: finalLocationName,
  }

  let updateQuery = supabase
    .from('booking_requests')
    .update(updatePayload)
    .eq('id', id)
    .eq('business_id', ctx.businessId)
  updateQuery = scopeBookingRequestQuery(updateQuery, ctx)

  const updated = await requireUpdatedRowId(
    updateQuery,
    'Não foi possível reagendar a consulta.',
  )
  if (updated.error) return updated

  const row = {
    ...(before as Record<string, unknown>),
    ...updatePayload,
  }
  const prevDate = (before.preferred_date as string | null) ?? null
  const prevTimeRaw = (before.preferred_time as string | null) ?? null
  const newTimeHm = timeHm ? normalizePreferredTimeHm(timeHm) : null

  routeBookingWebhookOrNative(
    ctx.businessId,
    await bookingPayloadFromBookingRow(row, 'booking_rescheduled', {
      bookingStatus: 'scheduled',
      preference: {
        date: date || null,
        time: newTimeHm,
      },
      scheduleChange: {
        previousPreferredDate: prevDate,
        previousPreferredTime: normalizePreferredTimeHm(prevTimeRaw),
        newPreferredDate: date || null,
        newPreferredTime: newTimeHm,
      },
    }),
  )

  {
    let patientId = (before.business_patient_id as string | null) ?? null
    if (!patientId) {
      patientId = await ensureBookingBusinessPatientLinkedForBusiness(
        id,
        ctx.businessId,
        String(before.patient_phone ?? ''),
        String(before.patient_name ?? ''),
      )
    }
    if (patientId) {
      const {
        data: { user: actor },
      } = await supabase.auth.getUser()
      const { recordPatientActivityEvent } = await import('@/lib/patients/patient-activity-log')
      void recordPatientActivityEvent({
        businessId: ctx.businessId,
        businessPatientId: patientId,
        eventType: 'booking_status_changed',
        summary: 'Agendamento remarcado',
        actorKind: 'user',
        actorUserId: actor?.id ?? null,
        bookingRequestId: id,
        metadata: {
          from_status: String(before.status ?? ''),
          to_status: 'scheduled',
          previous_date: prevDate,
          previous_time: prevTimeRaw,
          new_date: date,
          new_time: timeHm,
        },
      })
    }
  }

  revalidateBookingNotificationSurfaces(ctx.businessId)
  return {}
}

export async function getBookingRequestById(id: string): Promise<BookingRequest | null> {
  if (!isValidUuid(id)) return null
  const supabase = await createClient()
  const ctx = await resolveCallerCtx()
  if (!ctx) return null

  let selectQuery = supabase
    .from('booking_requests')
    .select(bookingListSelect(true, true))
    .eq('id', id)
    .eq('business_id', ctx.businessId)
  selectQuery = scopeBookingRequestQuery(selectQuery, ctx)
  const { data, error } = await selectQuery.maybeSingle()

  if (isMissingCheckedInAtColumn(error)) {
    let legacyQuery = supabase
      .from('booking_requests')
      .select(bookingListSelect(false, true))
      .eq('id', id)
      .eq('business_id', ctx.businessId)
    legacyQuery = scopeBookingRequestQuery(legacyQuery, ctx)
    const { data: legacyData } = await legacyQuery.maybeSingle()

    if (!legacyData) return null
    const legacyRequest = legacyData as unknown as BookingRequest
    legacyRequest.checked_in_at = null
    return {
      ...legacyRequest,
      business_id: ctx.businessId,
      person_profile_id: null,
      checked_in_at: null,
      patient_birth_date: null,
      patient_address_cep: null,
      patient_address_logradouro: null,
      patient_address_numero: null,
      patient_address_complemento: null,
      patient_address_bairro: null,
      patient_address_cidade: null,
      patient_address_estado: null,
    }
  }

  if (!data) return null
  const request = data as unknown as BookingRequest & { person_profile_id?: string | null }

  // Base record has no profile fields — initialise to null
  const baseRequest: BookingRequest = {
    ...request,
    business_id: ctx.businessId,
    person_profile_id: request.person_profile_id ?? null,
    checked_in_at: request.checked_in_at ?? null,
    session_paused_at: request.session_paused_at ?? null,
    session_pause_accumulated_seconds: request.session_pause_accumulated_seconds ?? 0,
    pre_attendance_ready_at: request.pre_attendance_ready_at ?? null,
    pre_attendance_ready_by: request.pre_attendance_ready_by ?? null,
    session_controller_user_id: request.session_controller_user_id ?? null,
    session_controller_at: request.session_controller_at ?? null,
    patient_birth_date: null,
    patient_address_cep: null,
    patient_address_logradouro: null,
    patient_address_numero: null,
    patient_address_complemento: null,
    patient_address_bairro: null,
    patient_address_cidade: null,
    patient_address_estado: null,
  }

  // Check if the patient has an active data-sharing consent for this business.
  if (request.user_id) {
    const { data: consent } = await supabase
      .from('booking_data_consents')
      .select('revoked_at')
      .eq('user_id', request.user_id)
      .eq('business_id', ctx.businessId)
      .maybeSingle()

    if (!consent || consent.revoked_at !== null) {
      return {
        ...baseRequest,
        patient_phone: 'Dados ocultados pelo paciente',
        notes: null,
        patient_convenio: null,
      }
    }

    // Consent is active — fetch extended profile via admin client (bypasses user-only RLS).
    const { createAdminClient } = await import('@/lib/db-client/admin')
    const admin = createAdminClient()

    // If booking was made for a saved person profile, use that profile's data.
    if (baseRequest.person_profile_id) {
      const { data: personProfile } = await admin
        .from('user_person_profiles')
        .select('birth_date, address_cep, address_logradouro, address_numero, address_complemento, address_bairro, address_cidade, address_estado')
        .eq('id', baseRequest.person_profile_id)
        .maybeSingle()

      const p = personProfile as {
        birth_date?: string | null
        address_cep?: string | null
        address_logradouro?: string | null
        address_numero?: string | null
        address_complemento?: string | null
        address_bairro?: string | null
        address_cidade?: string | null
        address_estado?: string | null
      } | null
      return {
        ...baseRequest,
        patient_birth_date: p?.birth_date ?? null,
        patient_address_cep: p?.address_cep ?? null,
        patient_address_logradouro: p?.address_logradouro ?? null,
        patient_address_numero: p?.address_numero ?? null,
        patient_address_complemento: p?.address_complemento ?? null,
        patient_address_bairro: p?.address_bairro ?? null,
        patient_address_cidade: p?.address_cidade ?? null,
        patient_address_estado: p?.address_estado ?? null,
      }
    }

    const { data: profile } = await admin
      .from('user_profiles')
      .select('full_name, birth_date, address_cep, address_logradouro, address_numero, address_complemento, address_bairro, address_cidade, address_estado')
      .eq('user_id', request.user_id)
      .maybeSingle()

    if (profile) {
      return {
        ...baseRequest,
        patient_birth_date:          profile.birth_date ?? null,
        patient_address_cep:         profile.address_cep ?? null,
        patient_address_logradouro:  profile.address_logradouro ?? null,
        patient_address_numero:      profile.address_numero ?? null,
        patient_address_complemento: profile.address_complemento ?? null,
        patient_address_bairro:      profile.address_bairro ?? null,
        patient_address_cidade:      profile.address_cidade ?? null,
        patient_address_estado:      profile.address_estado ?? null,
      }
    }
  }

  return baseRequest
}

export type ActiveSession = {
  id: string
  patient_name: string
  session_started_at: string
}

export async function getActiveSession(): Promise<ActiveSession | null> {
  const supabase = await createClient()
  const ctx = await resolveCallerCtx()
  if (!ctx) return null

  let query = supabase
    .from('booking_requests')
    .select('id, patient_name, session_started_at')
    .eq('business_id', ctx.businessId)
    .not('session_started_at', 'is', null)
    .is('session_ended_at', null)
    .is('session_paused_at', null)
    .neq('status', 'done')
    .limit(1)
  query = scopeBookingRequestQuery(query, ctx)

  return (await query.maybeSingle()).data as ActiveSession | null
}

const PATIENT_DATA_HIDDEN_PHONE = 'Dados ocultados pelo paciente'
const BOOKING_PATIENT_LINK_DENIED = 'Agendamento não encontrado.'

/**
 * Painel: vincula o agendamento ao paciente canônico. Negócio e escopo (vinculado/secretariado)
 * vêm da sessão; telefone e nome vêm do próprio agendamento, nunca do cliente.
 */
export async function ensureBookingBusinessPatientLinked(
  bookingId: string,
): Promise<{ error: string } | { businessPatientId: string }> {
  const id = typeof bookingId === 'string' ? bookingId.trim() : ''
  if (!id) return { error: BOOKING_PATIENT_LINK_DENIED }

  const ctx = await resolveCallerCtx()
  if (!ctx) return { error: 'Negócio não encontrado.' }

  const supabase = await createClient()
  let bookingQuery = supabase
    .from('booking_requests')
    .select('id, professional_id, location_id, business_patient_id, patient_phone, patient_name, contact_phone_available')
    .eq('id', id)
    .eq('business_id', ctx.businessId)
  bookingQuery = scopeBookingRequestQuery(bookingQuery, ctx)
  const { data: booking } = await bookingQuery.maybeSingle()
  if (!booking || !assertOperationalBookingRowAllowed(ctx, booking).ok) {
    return { error: BOOKING_PATIENT_LINK_DENIED }
  }
  if (booking.business_patient_id) {
    return { businessPatientId: booking.business_patient_id as string }
  }

  const linkedId = await ensureBookingBusinessPatientLinkedForBusiness(
    id,
    ctx.businessId,
    String(booking.patient_phone ?? ''),
    String(booking.patient_name ?? ''),
    booking.contact_phone_available !== false,
  )
  if (!linkedId) {
    return { error: 'Não foi possível vincular o paciente. Edite o contato e tente de novo.' }
  }
  return { businessPatientId: linkedId }
}

/**
 * Agendamento público (anon/auth): vincula paciente canônico via service role e
 * grava cidade quando informada (form ou perfil da pessoa).
 */
async function syncPublicBookingPatientCity(params: {
  businessId: string
  bookingId: string
  patientName: string
  patientPhone: string
  cityFromForm: string
  personProfileId: string | null
}): Promise<void> {
  const { normalizePatientCity } = await import('@/lib/patients/normalize-patient-name')
  const { normalizePhoneDigits } = await import('@/lib/patients/business-patient')
  const { normalizePatientNameForKey } = await import('@/lib/patients/patient-identity')

  let city = normalizePatientCity(params.cityFromForm)
  const admin = createAdminClient()

  if (!city && params.personProfileId) {
    const { data: person } = await admin
      .from('user_person_profiles')
      .select('address_cidade')
      .eq('id', params.personProfileId)
      .maybeSingle()
    city = normalizePatientCity(person?.address_cidade)
  }

  if (!city) return

  const name = normalizePatientDisplayName(params.patientName)
  const phoneDigits = normalizePhoneDigits(params.patientPhone)
  const normalizedName = normalizePatientNameForKey(name)
  if (!name || !phoneDigits || !normalizedName) return

  const { data: existingBooking } = await admin
    .from('booking_requests')
    .select('business_patient_id')
    .eq('id', params.bookingId)
    .eq('business_id', params.businessId)
    .maybeSingle()

  let patientId =
    typeof existingBooking?.business_patient_id === 'string'
      ? existingBooking.business_patient_id
      : null

  if (!patientId) {
    const { data: alias } = await admin
      .from('patient_identity_aliases')
      .select('business_patient_id')
      .eq('business_id', params.businessId)
      .eq('phone_digits', phoneDigits)
      .eq('normalized_name', normalizedName)
      .maybeSingle()
    patientId =
      typeof alias?.business_patient_id === 'string' ? alias.business_patient_id : null
  }

  if (!patientId) {
    const { data: created, error: createErr } = await admin
      .from('business_patients')
      .insert({
        business_id: params.businessId,
        canonical_name: name,
        canonical_phone: params.patientPhone,
        city,
      })
      .select('id')
      .single()
    if (createErr || !created?.id) return
    patientId = created.id
    await admin.from('patient_identity_aliases').insert({
      business_id: params.businessId,
      business_patient_id: patientId,
      phone_digits: phoneDigits,
      normalized_name: normalizedName,
      display_name: name,
      source: 'booking',
    })
  } else {
    await admin
      .from('business_patients')
      .update({ city, updated_at: new Date().toISOString() })
      .eq('id', patientId)
      .eq('business_id', params.businessId)
  }

  await admin
    .from('booking_requests')
    .update({ business_patient_id: patientId })
    .eq('id', params.bookingId)
    .eq('business_id', params.businessId)
}

export type UpdateBookingPatientContactExtras = {
  patientConvenio?: string
  notes?: string
  patientCity?: string
}

export type UpdateBookingPatientContactResult =
  | {
      success: true
      patientName: string
      patientPhone: string
      patientConvenio: string | null
      notes: string | null
      patientCity: string | null
    }
  | { error: string }

function revalidateBookingPatientContactSurfaces() {
  revalidatePath('/p/dashboard/agenda')
  revalidatePath('/p/dashboard/requests')
  revalidatePath('/p/dashboard/consultas')
  revalidatePath('/p/dashboard/patients')
  revalidatePath('/p/dashboard/session')
  revalidatePath('/p/dashboard', 'layout')
}

/** Cidade canônica do paciente do agendamento (business_patients.city). */
export async function getBookingPatientCity(
  bookingId: string,
): Promise<{ city: string | null } | { error: string }> {
  const ctx = await resolveCallerCtx()
  if (!ctx) return { error: 'Negócio não encontrado.' }
  if (!isValidUuid(bookingId)) return { error: 'Consulta inválida.' }

  const supabase = await createClient()
  let selectQuery = supabase
    .from('booking_requests')
    .select('business_patient_id')
    .eq('id', bookingId)
    .eq('business_id', ctx.businessId)
  selectQuery = scopeBookingRequestQuery(selectQuery, ctx)

  const { data: booking, error: selErr } = await selectQuery.maybeSingle()
  if (selErr || !booking) return { error: 'Consulta não encontrada.' }

  const patientId = (booking.business_patient_id as string | null) ?? null
  if (!patientId) return { city: null }

  const { data: patient } = await supabase
    .from('business_patients')
    .select('city')
    .eq('id', patientId)
    .eq('business_id', ctx.businessId)
    .maybeSingle()

  const city = typeof patient?.city === 'string' ? patient.city.trim() : ''
  return { city: city || null }
}

/** Corrige contato do agendamento (nome, telefone, convênio, obs) e cidade no cadastro canônico. */
export async function updateBookingPatientContact(
  bookingId: string,
  newNameRaw: string,
  newPhoneRaw: string,
  extras: UpdateBookingPatientContactExtras = {},
): Promise<UpdateBookingPatientContactResult> {
  const ctx = await resolveCallerCtx()
  if (!ctx) return { error: 'Negócio não encontrado.' }
  if (!isValidUuid(bookingId)) return { error: 'Consulta inválida.' }

  const newName = normalizePatientDisplayName(newNameRaw)
  const newPhone = normalizeBrazilPhoneDigits(newPhoneRaw)

  if (newName.length < 2) return { error: 'Nome deve ter ao menos 2 caracteres.' }
  if (!newPhone || newPhone.length < 12) {
    return { error: 'Telefone inválido. Informe com DDD (ou já com código 55).' }
  }

  const convenioCheck = validateOptionalPatientConvenio(extras.patientConvenio)
  if (!convenioCheck.ok) return { error: convenioCheck.error }

  const notesRaw = (extras.notes ?? '').trim()
  if (notesRaw.length > 200) {
    return { error: 'As observações devem ter no máximo 200 caracteres.' }
  }
  const notesValue = notesRaw.length > 0 ? notesRaw : null

  const { normalizePatientCity } = await import('@/lib/patients/normalize-patient-name')
  const cityValue = normalizePatientCity(extras.patientCity) || null

  const supabase = await createClient()
  let selectQuery = supabase
    .from('booking_requests')
    .select('id, patient_name, patient_phone, patient_convenio, notes, business_patient_id')
    .eq('id', bookingId)
    .eq('business_id', ctx.businessId)
  selectQuery = scopeBookingRequestQuery(selectQuery, ctx)

  const { data: booking, error: selErr } = await selectQuery.maybeSingle()
  if (selErr || !booking) return { error: 'Consulta não encontrada.' }

  const oldName = String(booking.patient_name ?? '').trim()
  const oldPhone = String(booking.patient_phone ?? '').trim()
  const oldConvenio = (booking.patient_convenio as string | null)?.trim() || null
  const oldNotes = (booking.notes as string | null)?.trim() || null

  if (oldPhone === PATIENT_DATA_HIDDEN_PHONE) {
    return { error: 'Os dados de contato foram ocultados pelo paciente e não podem ser editados.' }
  }

  let patientId = (booking.business_patient_id as string | null) ?? null
  let oldCity: string | null = null
  if (patientId) {
    const { data: patientRow } = await supabase
      .from('business_patients')
      .select('city')
      .eq('id', patientId)
      .eq('business_id', ctx.businessId)
      .maybeSingle()
    oldCity = typeof patientRow?.city === 'string' ? patientRow.city.trim() || null : null
  }

  const { patientNamesMatch } = await import('@/lib/patients/patient-identity')
  const phoneUnchanged = normalizeBrazilPhoneDigits(oldPhone) === newPhone
  const nameUnchanged = patientNamesMatch(oldName, newName)
  const convenioUnchanged = (oldConvenio ?? null) === (convenioCheck.value ?? null)
  const notesUnchanged = (oldNotes ?? null) === (notesValue ?? null)
  const cityUnchanged = (oldCity ?? null) === (cityValue ?? null)

  if (nameUnchanged && phoneUnchanged && convenioUnchanged && notesUnchanged && cityUnchanged) {
    return {
      success: true,
      patientName: oldName,
      patientPhone: oldPhone,
      patientConvenio: oldConvenio,
      notes: oldNotes,
      patientCity: oldCity,
    }
  }

  let updateQuery = supabase
    .from('booking_requests')
    .update({
      patient_name: newName,
      patient_phone: newPhone,
      patient_convenio: convenioCheck.value,
      notes: notesValue,
    })
    .eq('id', bookingId)
    .eq('business_id', ctx.businessId)
  updateQuery = scopeBookingRequestQuery(updateQuery, ctx)

  const { data: updated, error: updateErr } = await updateQuery.select('id').maybeSingle()
  if (updateErr || !updated) return { error: 'Não foi possível atualizar os dados de contato.' }

  if (!patientId && oldName && oldPhone) {
    patientId = await ensureBookingBusinessPatientLinkedForBusiness(
      bookingId,
      ctx.businessId,
      oldPhone,
      oldName,
    )
  }

  if (patientId) {
    const { syncBusinessPatientContact } = await import('@/lib/patients/business-patient-contact-sync')
    const syncResult = await syncBusinessPatientContact({
      businessId: ctx.businessId,
      patientId,
      newName,
      newPhone,
      source: 'booking',
    })
    if ('error' in syncResult) return syncResult

    if (!cityUnchanged) {
      const { error: cityErr } = await supabase
        .from('business_patients')
        .update({ city: cityValue, updated_at: new Date().toISOString() })
        .eq('id', patientId)
        .eq('business_id', ctx.businessId)
      if (cityErr) return { error: 'Não foi possível atualizar a cidade do paciente.' }
    }
  } else if (cityValue) {
    // Sem cadastro canônico ainda: cria vínculo e grava cidade.
    const linkedId = await ensureBookingBusinessPatientLinkedForBusiness(
      bookingId,
      ctx.businessId,
      newPhone,
      newName,
    )
    if (linkedId) {
      const { error: cityErr } = await supabase
        .from('business_patients')
        .update({ city: cityValue, updated_at: new Date().toISOString() })
        .eq('id', linkedId)
        .eq('business_id', ctx.businessId)
      if (cityErr) return { error: 'Não foi possível atualizar a cidade do paciente.' }
      patientId = linkedId
    }
  }

  revalidateBookingPatientContactSurfaces()
  return {
    success: true,
    patientName: newName,
    patientPhone: newPhone,
    patientConvenio: convenioCheck.value,
    notes: notesValue,
    patientCity: cityValue,
  }
}

export async function checkIn(id: string): Promise<{ error?: string }> {
  return instrumentServerAction('checkIn', async () => {
  const supabase = await createClient()
  const ctx = await resolveCallerCtx()
  if (!ctx) return { error: 'Negócio não encontrado.' }
  if (!isValidUuid(id)) return { error: 'Consulta inválida.' }

  let selectQuery = supabase
    .from('booking_requests')
    .select('id, status, checked_in_at, session_started_at, patient_phone, patient_name, business_patient_id, contact_phone_available')
    .eq('id', id)
    .eq('business_id', ctx.businessId)
  selectQuery = scopeBookingRequestQuery(selectQuery, ctx)

  const { data: booking, error: selErr } = await selectQuery.maybeSingle()
  if (selErr) return { error: 'Não foi possível registrar o check-in.' }
  if (!booking) return { error: 'Consulta não encontrada.' }
  if (booking.status !== 'scheduled') {
    return { error: 'Check-in só está disponível para consultas confirmadas.' }
  }
  if (booking.session_started_at) return { error: 'Atendimento já iniciado.' }
  if (booking.checked_in_at) return {}

  let updateQuery = supabase
    .from('booking_requests')
    .update({ checked_in_at: new Date().toISOString() })
    .eq('id', id)
    .eq('business_id', ctx.businessId)
    .is('checked_in_at', null)
  updateQuery = scopeBookingRequestQuery(updateQuery, ctx)

  const { data, error } = await updateQuery.select('id').maybeSingle()
  if (error) return { error: 'Não foi possível registrar o check-in.' }
  if (!data) return { error: 'Não foi possível registrar o check-in.' }

  let patientId = (booking.business_patient_id as string | null) ?? null
  if (
    !patientId &&
    booking.patient_name &&
    (booking.contact_phone_available === false || booking.patient_phone)
  ) {
    patientId = await ensureBookingBusinessPatientLinkedForBusiness(
      id,
      ctx.businessId,
      String(booking.patient_phone ?? ''),
      String(booking.patient_name),
      booking.contact_phone_available !== false,
    )
  }

  if (patientId) {
    const {
      data: { user: actor },
    } = await supabase.auth.getUser()
    const { recordPatientActivityEvent } = await import('@/lib/patients/patient-activity-log')
    void recordPatientActivityEvent({
      businessId: ctx.businessId,
      businessPatientId: patientId,
      eventType: 'booking_checked_in',
      summary: 'Check-in registrado',
      actorKind: 'user',
      actorUserId: actor?.id ?? null,
      bookingRequestId: id,
    })
  }

  revalidatePath('/p/dashboard/agenda')
  revalidatePath('/p/dashboard/session')
  revalidatePath('/p/dashboard/home')
  revalidatePath('/p/dashboard/check-in')
  revalidatePath('/p/dashboard', 'layout')
  return {}
  })
}

export async function cancelCheckIn(id: string): Promise<{ error?: string }> {
  return instrumentServerAction('cancelCheckIn', async () => {
  const supabase = await createClient()
  const ctx = await resolveCallerCtx()
  if (!ctx) return { error: 'Negócio não encontrado.' }
  if (!isValidUuid(id)) return { error: 'Consulta inválida.' }

  let updateQuery = supabase
    .from('booking_requests')
    .update({ checked_in_at: null })
    .eq('id', id)
    .eq('business_id', ctx.businessId)
    .not('checked_in_at', 'is', null)
    .is('session_started_at', null)
  updateQuery = scopeBookingRequestQuery(updateQuery, ctx)

  const { data, error } = await updateQuery.select('id').maybeSingle()
  if (error) return { error: 'Não foi possível cancelar o check-in.' }
  if (!data) return { error: 'Check-in não encontrado ou atendimento já iniciado.' }
  revalidatePath('/p/dashboard/agenda')
  revalidatePath('/p/dashboard/session')
  revalidatePath('/p/dashboard/home')
  revalidatePath('/p/dashboard/check-in')
  revalidatePath('/p/dashboard', 'layout')
  return {}
  })
}

export async function startSession(id: string): Promise<{ error?: string }> {
  const supabase = await createClient()
  const ctx = await resolveCallerCtx()
  if (!ctx) return { error: 'Negócio não encontrado.' }

  // Block starting a new session if a different one is already active (not paused)
  let existingQuery = supabase
    .from('booking_requests')
    .select('id')
    .eq('business_id', ctx.businessId)
    .not('session_started_at', 'is', null)
    .is('session_ended_at', null)
    .is('session_paused_at', null)
    .neq('status', 'done')
    .neq('id', id)
    .limit(1)
  existingQuery = scopeBookingRequestQuery(existingQuery, ctx)
  const { data: existing } = await existingQuery.maybeSingle()

  if (existing) return { error: 'Já existe uma sessão em andamento. Encerre-a ou pause-a antes de iniciar outra.' }

  let selectQuery = supabase
    .from('booking_requests')
    .select(
      'id, patient_phone, patient_name, business_patient_id, contact_phone_available, session_started_at',
    )
    .eq('id', id)
    .eq('business_id', ctx.businessId)
  selectQuery = scopeBookingRequestQuery(selectQuery, ctx)
  const { data: booking, error: selErr } = await selectQuery.maybeSingle()
  if (selErr || !booking) return { error: 'Consulta não encontrada.' }

  const user = await getServerUser()
  if (!user) return { error: 'Sessão expirada.' }

  let updateQuery = supabase
    .from('booking_requests')
    .update({
      session_started_at: new Date().toISOString(),
      session_ended_at: null,
      session_paused_at: null,
      session_pause_accumulated_seconds: 0,
      pre_attendance_ready_at: null,
      pre_attendance_ready_by: null,
      session_controller_user_id: user.id,
      session_controller_at: new Date().toISOString(),
    })
    .eq('id', id)
    .eq('business_id', ctx.businessId)
    .is('session_started_at', null) // idempotent — no-op if already started
  updateQuery = scopeBookingRequestQuery(updateQuery, ctx)

  const { error } = await updateQuery
  if (error) {
    console.error('[startSession]', error.message)
    return { error: 'Não foi possível iniciar o atendimento. Tente novamente.' }
  }

  // Garante paciente canônico também sem telefone (mesmo critério do check-in).
  if (
    !booking.business_patient_id &&
    booking.patient_name &&
    (booking.contact_phone_available === false || booking.patient_phone)
  ) {
    await ensureBookingBusinessPatientLinkedForBusiness(
      id,
      ctx.businessId,
      String(booking.patient_phone ?? ''),
      String(booking.patient_name),
      booking.contact_phone_available !== false,
    )
  }

  revalidatePath('/p/dashboard/agenda')
  revalidatePath('/p/dashboard/home')
  revalidatePath('/p/dashboard/check-in')
  revalidatePath('/p/dashboard/session')
  revalidatePath(`/p/atendimento/${id}`)
  revalidatePath('/p/dashboard', 'layout')
  return {}
}

export async function endSession(id: string): Promise<{ error?: string }> {
  const supabase = await createClient()
  const ctx = await resolveCallerCtx()
  if (!ctx) return { error: 'Negócio não encontrado.' }
  if (ctx.isSecretariado) {
    return { error: 'Secretariado não pode encerrar o atendimento.' }
  }

  let updateQuery = supabase
    .from('booking_requests')
    .update({
      session_ended_at: new Date().toISOString(),
      session_paused_at: null,
      pre_attendance_ready_at: null,
      pre_attendance_ready_by: null,
      session_controller_user_id: null,
      session_controller_at: null,
    })
    .eq('id', id)
    .eq('business_id', ctx.businessId)
  updateQuery = scopeBookingRequestQuery(updateQuery, ctx)

  const { error } = await updateQuery
  if (error) {
    console.error('[endSession]', error.message)
    return { error: 'Não foi possível encerrar o atendimento. Tente novamente.' }
  }

  const { finalizeEncounterSnapshots } = await import('@/lib/actions/prontuario-encounter')
  const { finalizeSessionClinicalRecords } = await import(
    '@/lib/clinical-documents/session-clinical-records'
  )
  await Promise.all([
    finalizeEncounterSnapshots(id),
    finalizeSessionClinicalRecords(ctx, id),
  ])

  revalidatePath(`/p/atendimento/${id}`)
  revalidatePath('/p/dashboard/session')
  revalidatePath('/p/dashboard/agenda')
  revalidatePath('/p/dashboard/home')
  revalidatePath('/p/dashboard/consultas')
  revalidatePath('/p/dashboard/check-in')
  revalidatePath('/p/dashboard', 'layout')
  return {}
}

/**
 * Pauses an active session so another attendance can start. Does not finalize clinical records.
 * Walk-ins sem horário ganham preferred_date/time na pausa para continuar visíveis na agenda.
 */
export async function pauseSession(id: string): Promise<{ error?: string }> {
  const supabase = await createClient()
  const ctx = await resolveCallerCtx()
  if (!ctx) return { error: 'Negócio não encontrado.' }
  if (!isValidUuid(id)) return { error: 'Consulta inválida.' }

  let selectQuery = supabase
    .from('booking_requests')
    .select(
      'id, session_started_at, session_ended_at, session_paused_at, status, preferred_date, preferred_time, checked_in_at',
    )
    .eq('id', id)
    .eq('business_id', ctx.businessId)
  selectQuery = scopeBookingRequestQuery(selectQuery, ctx)
  const { data: booking, error: selErr } = await selectQuery.maybeSingle()
  if (selErr || !booking) return { error: 'Consulta não encontrada.' }

  if (!booking.session_started_at) return { error: 'Atendimento ainda não foi iniciado.' }
  if (booking.session_ended_at || booking.status === 'done') {
    return { error: 'Atendimento já encerrado.' }
  }
  if (booking.session_paused_at) return {}

  const pausedAt = new Date().toISOString()
  const updatePayload: Record<string, unknown> = {
    session_paused_at: pausedAt,
    session_controller_user_id: null,
    session_controller_at: null,
  }
  applyAgendaSlotIfMissing(booking, pausedAt, updatePayload)

  let updateQuery = supabase
    .from('booking_requests')
    .update(updatePayload)
    .eq('id', id)
    .eq('business_id', ctx.businessId)
    .not('session_started_at', 'is', null)
    .is('session_ended_at', null)
    .is('session_paused_at', null)
  updateQuery = scopeBookingRequestQuery(updateQuery, ctx)

  const { data, error } = await updateQuery.select('id').maybeSingle()
  if (error) return { error: 'Não foi possível pausar o atendimento.' }
  if (!data) return { error: 'Não foi possível pausar o atendimento.' }

  revalidatePath(`/p/atendimento/${id}`)
  revalidatePath('/p/dashboard/session')
  revalidatePath('/p/dashboard/agenda')
  revalidatePath('/p/dashboard/home')
  revalidatePath('/p/dashboard/check-in')
  revalidatePath('/p/dashboard', 'layout')
  return {}
}

/**
 * Resumes a paused session. Blocked if another session is already active.
 */
export async function resumeSession(id: string): Promise<{ error?: string }> {
  const supabase = await createClient()
  const ctx = await resolveCallerCtx()
  if (!ctx) return { error: 'Negócio não encontrado.' }
  if (!isValidUuid(id)) return { error: 'Consulta inválida.' }

  let existingQuery = supabase
    .from('booking_requests')
    .select('id')
    .eq('business_id', ctx.businessId)
    .not('session_started_at', 'is', null)
    .is('session_ended_at', null)
    .is('session_paused_at', null)
    .neq('status', 'done')
    .neq('id', id)
    .limit(1)
  existingQuery = scopeBookingRequestQuery(existingQuery, ctx)
  const { data: existing } = await existingQuery.maybeSingle()
  if (existing) {
    return { error: 'Já existe uma sessão em andamento. Encerre-a ou pause-a antes de retomar outra.' }
  }

  let selectQuery = supabase
    .from('booking_requests')
    .select(
      'id, session_started_at, session_ended_at, session_paused_at, session_pause_accumulated_seconds, status',
    )
    .eq('id', id)
    .eq('business_id', ctx.businessId)
  selectQuery = scopeBookingRequestQuery(selectQuery, ctx)
  const { data: booking, error: selErr } = await selectQuery.maybeSingle()
  if (selErr || !booking) return { error: 'Consulta não encontrada.' }

  if (!booking.session_started_at) return { error: 'Atendimento ainda não foi iniciado.' }
  if (booking.session_ended_at || booking.status === 'done') {
    return { error: 'Atendimento já encerrado.' }
  }
  if (!booking.session_paused_at) return {}

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Sessão expirada.' }

  const pausedAtMs = new Date(booking.session_paused_at).getTime()
  const pauseDeltaSec = Number.isNaN(pausedAtMs)
    ? 0
    : Math.max(0, Math.floor((Date.now() - pausedAtMs) / 1000))
  const prevAccum =
    typeof booking.session_pause_accumulated_seconds === 'number'
      ? booking.session_pause_accumulated_seconds
      : 0

  const now = new Date().toISOString()
  let updateQuery = supabase
    .from('booking_requests')
    .update({
      session_paused_at: null,
      session_pause_accumulated_seconds: prevAccum + pauseDeltaSec,
      pre_attendance_ready_at: null,
      pre_attendance_ready_by: null,
      session_controller_user_id: user.id,
      session_controller_at: now,
    })
    .eq('id', id)
    .eq('business_id', ctx.businessId)
    .not('session_paused_at', 'is', null)
    .is('session_ended_at', null)
  updateQuery = scopeBookingRequestQuery(updateQuery, ctx)

  const { data, error } = await updateQuery.select('id').maybeSingle()
  if (error) return { error: 'Não foi possível retomar o atendimento.' }
  if (!data) return { error: 'Não foi possível retomar o atendimento.' }

  revalidatePath(`/p/atendimento/${id}`)
  revalidatePath('/p/dashboard/session')
  revalidatePath('/p/dashboard/agenda')
  revalidatePath('/p/dashboard/home')
  revalidatePath('/p/dashboard/check-in')
  revalidatePath('/p/dashboard', 'layout')
  return {}
}

/**
 * Pausa a sessão e marca pré-atendimento como pronto (fila para Assumir no consultório).
 */
export async function concludePreAttendance(id: string): Promise<{ error?: string }> {
  const supabase = await createClient()
  const ctx = await resolveCallerCtx()
  if (!ctx) return { error: 'Negócio não encontrado.' }
  if (!isValidUuid(id)) return { error: 'Consulta inválida.' }

  let selectQuery = supabase
    .from('booking_requests')
    .select(
      'id, session_started_at, session_ended_at, session_paused_at, status, preferred_date, preferred_time, checked_in_at, pre_attendance_ready_at',
    )
    .eq('id', id)
    .eq('business_id', ctx.businessId)
  selectQuery = scopeBookingRequestQuery(selectQuery, ctx)
  const { data: booking, error: selErr } = await selectQuery.maybeSingle()
  if (selErr || !booking) return { error: 'Consulta não encontrada.' }

  if (!booking.session_started_at) return { error: 'Atendimento ainda não foi iniciado.' }
  if (booking.session_ended_at || booking.status === 'done') {
    return { error: 'Atendimento já encerrado.' }
  }

  const now = new Date().toISOString()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const updatePayload: Record<string, unknown> = {
    session_paused_at: booking.session_paused_at ?? now,
    pre_attendance_ready_at: now,
    pre_attendance_ready_by: user?.id ?? null,
    session_controller_user_id: null,
    session_controller_at: null,
  }
  applyAgendaSlotIfMissing(booking, now, updatePayload)

  let updateQuery = supabase
    .from('booking_requests')
    .update(updatePayload)
    .eq('id', id)
    .eq('business_id', ctx.businessId)
    .not('session_started_at', 'is', null)
    .is('session_ended_at', null)
  updateQuery = scopeBookingRequestQuery(updateQuery, ctx)

  const { data, error } = await updateQuery.select('id').maybeSingle()
  if (error) return { error: 'Não foi possível concluir o pré-atendimento.' }
  if (!data) return { error: 'Não foi possível concluir o pré-atendimento.' }

  revalidatePath(`/p/atendimento/${id}`)
  revalidatePath('/p/dashboard/session')
  revalidatePath('/p/dashboard/agenda')
  revalidatePath('/p/dashboard/home')
  revalidatePath('/p/dashboard/check-in')
  revalidatePath('/p/dashboard', 'layout')
  return {}
}

/**
 * Assume o controle de uma sessão pausada / pré-pronta (resume) ou ativa com outro controller.
 */
export async function assumeSessionControl(id: string): Promise<{ error?: string }> {
  const supabase = await createClient()
  const ctx = await resolveCallerCtx()
  if (!ctx) return { error: 'Negócio não encontrado.' }
  if (!isValidUuid(id)) return { error: 'Consulta inválida.' }

  let selectQuery = supabase
    .from('booking_requests')
    .select(
      'id, session_started_at, session_ended_at, session_paused_at, session_pause_accumulated_seconds, status, session_controller_user_id',
    )
    .eq('id', id)
    .eq('business_id', ctx.businessId)
  selectQuery = scopeBookingRequestQuery(selectQuery, ctx)
  const { data: booking, error: selErr } = await selectQuery.maybeSingle()
  if (selErr || !booking) return { error: 'Consulta não encontrada.' }

  if (!booking.session_started_at) return { error: 'Atendimento ainda não foi iniciado.' }
  if (booking.session_ended_at || booking.status === 'done') {
    return { error: 'Atendimento já encerrado.' }
  }

  if (booking.session_paused_at) {
    return resumeSession(id)
  }

  // Sessão ativa: só troca o controller (soft-lock), sem bloquear por outra sessão.
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Sessão expirada.' }
  if (booking.session_controller_user_id === user.id) return {}

  const now = new Date().toISOString()
  let updateQuery = supabase
    .from('booking_requests')
    .update({
      session_controller_user_id: user.id,
      session_controller_at: now,
    })
    .eq('id', id)
    .eq('business_id', ctx.businessId)
    .is('session_ended_at', null)
    .is('session_paused_at', null)
  updateQuery = scopeBookingRequestQuery(updateQuery, ctx)

  const { data, error } = await updateQuery.select('id').maybeSingle()
  if (error) return { error: 'Não foi possível assumir o atendimento.' }
  if (!data) return { error: 'Não foi possível assumir o atendimento.' }

  revalidatePath(`/p/atendimento/${id}`)
  revalidatePath('/p/dashboard', 'layout')
  return {}
}

/** Heartbeat do controller enquanto o atendimento está aberto e ativo.
 * Se não houver controller, reivindica para o usuário atual (sessões legadas).
 */
export async function touchSessionController(id: string): Promise<{ error?: string }> {
  const supabase = await createClient()
  const ctx = await resolveCallerCtx()
  if (!ctx) return { error: 'Negócio não encontrado.' }
  if (!isValidUuid(id)) return { error: 'Consulta inválida.' }

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Sessão expirada.' }

  const now = new Date().toISOString()

  // Atualiza heartbeat se já sou o controller.
  let updateMine = supabase
    .from('booking_requests')
    .update({ session_controller_at: now })
    .eq('id', id)
    .eq('business_id', ctx.businessId)
    .eq('session_controller_user_id', user.id)
    .is('session_ended_at', null)
    .is('session_paused_at', null)
  updateMine = scopeBookingRequestQuery(updateMine, ctx)
  const { data: mine } = await updateMine.select('id').maybeSingle()
  if (mine) return {}

  // Sessão sem controller: reivindica (soft-lock legado / race).
  let claim = supabase
    .from('booking_requests')
    .update({
      session_controller_user_id: user.id,
      session_controller_at: now,
    })
    .eq('id', id)
    .eq('business_id', ctx.businessId)
    .is('session_controller_user_id', null)
    .is('session_ended_at', null)
    .is('session_paused_at', null)
  claim = scopeBookingRequestQuery(claim, ctx)
  const { error } = await claim
  if (error) return { error: 'Não foi possível atualizar o controle da sessão.' }
  return {}
}


/**
 * Ends the session and marks the booking as done in a single update.
 * Called when the professional stops the session from the session page.
 */
export async function endSessionAndMarkDone(
  id: string,
  billing?: ConsultationBillingInput | null,
  recall?: { intervalMonths: ReturnReminderIntervalMonths | null },
): Promise<{ error?: string }> {
  const supabase = await createClient()
  const ctx = await resolveCallerCtx()
  if (!ctx) return { error: 'Negócio não encontrado.' }
  if (ctx.isSecretariado) {
    return { error: 'Secretariado não pode encerrar o atendimento. Use Concluir pré ou Pausar.' }
  }

  let selectQuery = supabase
    .from('booking_requests')
    .select(
      'id, patient_phone, professional_id, preferred_date, preferred_time, session_started_at, checked_in_at',
    )
    .eq('id', id)
    .eq('business_id', ctx.businessId)
  selectQuery = scopeBookingRequestQuery(selectQuery, ctx)

  const { data: before, error: selErr } = await selectQuery.single()
  if (selErr || !before) return { error: selErr?.message ?? 'Solicitação não encontrada.' }

  const endedAt = new Date().toISOString()
  const updatePayload: Record<string, unknown> = {
    session_ended_at: endedAt,
    session_paused_at: null,
    pre_attendance_ready_at: null,
    pre_attendance_ready_by: null,
    session_controller_user_id: null,
    session_controller_at: null,
    status: 'done',
  }

  if (billing != null) {
    const msg = validateConsultationBilling(billing)
    if (msg) return { error: msg }
    Object.assign(updatePayload, inputToConsultationBilling(billing))
  }

  applyAgendaSlotIfMissing(before, endedAt, updatePayload)

  let updateQuery = supabase
    .from('booking_requests')
    .update(updatePayload)
    .eq('id', id)
    .eq('business_id', ctx.businessId)
  updateQuery = scopeBookingRequestQuery(updateQuery, ctx)

  const { error } = await updateQuery
  if (error) {
    console.error('[endSessionAndMarkDone]', error.message)
    return { error: 'Não foi possível concluir o atendimento. Tente novamente.' }
  }

  const { finalizeEncounterSnapshots } = await import('@/lib/actions/prontuario-encounter')
  const { finalizeSessionClinicalRecords } = await import(
    '@/lib/clinical-documents/session-clinical-records'
  )

  // Pós-update em paralelo: recalls + snapshots + docs clínicos (independentes entre si).
  const postUpdateTasks: Promise<unknown>[] = [
    completeRecallsAfterConsultationDone(ctx, before),
    finalizeEncounterSnapshots(id),
    finalizeSessionClinicalRecords(ctx, id),
  ]

  if (recall !== undefined) {
    postUpdateTasks.push(
      (async () => {
        const { upsertConsultationRecallFromCheckout } = await import(
          '@/lib/actions/consultation-recalls'
        )
        const recallRes = await upsertConsultationRecallFromCheckout({
          bookingRequestId: id,
          intervalMonths: recall.intervalMonths,
        })
        if (recallRes.error) {
          console.error('[endSessionAndMarkDone] recall', recallRes.error)
        }
      })(),
    )
  }

  await Promise.all(postUpdateTasks)

  revalidateConsultationBillingSurfaces(ctx.businessId)
  revalidatePath('/b/dashboard/reports/retornos')
  revalidatePath('/p/dashboard/reports/retornos')
  revalidatePath(`/p/atendimento/${id}`)
  revalidatePath('/p/dashboard/session')
  revalidatePath('/p/dashboard/agenda')
  revalidatePath('/p/dashboard/home')
  revalidatePath('/p/dashboard/consultas')
  revalidatePath('/p/dashboard/check-in')
  // Layouts invalidam o shell inteiro — só o necessário para badges/nav pós-consulta.
  revalidatePath('/p/dashboard', 'layout')
  return {}
}

export async function scheduleNextSession(input: {
  patientName: string
  patientPhone: string
  date: string
  time: string
  serviceName: string | null
  professionalName: string | null
  serviceId?: string | null
  serviceDurationMin?: number | null
  professionalId?: string | null
  locationId?: string | null
  locationName?: string | null
  patientConvenio?: string | null
}): Promise<{ error?: string }> {
  const supabase = await createClient()
  const ctx = await resolveCallerCtx()
  if (!ctx) return { error: 'Negócio não encontrado.' }
  if (ctx.isSecretariado) return { error: 'Acesso negado.' }

  const patientName = normalizePatientDisplayName(input.patientName)
  const normalizedPhone = normalizeBrazilPhoneDigits(input.patientPhone)
  if (!patientName) return { error: 'Informe o nome do paciente.' }
  if (!normalizedPhone || normalizedPhone.length < 12) {
    return { error: 'Telefone inválido.' }
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.date)) return { error: 'Data inválida.' }
  const timeHm = (input.time ?? '').trim().slice(0, 5)
  if (!isValidHmTime(timeHm)) {
    return { error: 'Informe um horário válido (ex.: 10:00 ou 10:20).' }
  }

  const professionalId = ctx.linkedProfId ?? input.professionalId?.trim() ?? null
  const professionalName = input.professionalName?.trim() || null
  const serviceId = input.serviceId?.trim() || null
  const serviceName = input.serviceName?.trim() || null
  const serviceDurationMin =
    typeof input.serviceDurationMin === 'number' && input.serviceDurationMin > 0
      ? input.serviceDurationMin
      : 30
  const locationId = input.locationId?.trim() || null
  const locationName = input.locationName?.trim() || null
  const convenioCheck = validateOptionalPatientConvenio(input.patientConvenio ?? undefined)
  if (!convenioCheck.ok) return { error: convenioCheck.error }

  if (professionalId) {
    const profGate = assertOperationalProfessionalAllowed(ctx, professionalId)
    if (!profGate.ok) return { error: profGate.error }
  }
  if (locationId) {
    const locGate = assertOperationalLocationAllowed(ctx, locationId)
    if (!locGate.ok) return { error: locGate.error }
  }

  const { data: inserted, error } = await supabase
    .from('booking_requests')
    .insert({
      business_id: ctx.businessId,
      patient_name: patientName,
      patient_phone: normalizedPhone,
      preferred_date: input.date,
      preferred_time: timeHm,
      service_id: serviceId,
      service_name: serviceName,
      service_duration_min: serviceDurationMin,
      professional_id: professionalId,
      professional_name: professionalName,
      location_id: locationId,
      location_name: locationName,
      patient_convenio: convenioCheck.value,
      status: 'scheduled',
    })
    .select('id')
    .single()

  if (error) return { error: 'Não foi possível agendar a próxima sessão.' }
  if (!inserted?.id) return { error: 'Não foi possível agendar a próxima sessão.' }

  await ensureBookingBusinessPatientLinkedForBusiness(
    inserted.id,
    ctx.businessId,
    normalizedPhone,
    patientName,
  )

  await completeActiveRecallsForPatient({
    businessId: ctx.businessId,
    patientPhone: normalizedPhone,
    professionalId: professionalId ?? null,
  })

  revalidatePath('/p/dashboard/agenda')
  revalidatePath('/p/dashboard/home')
  revalidatePath('/p/dashboard/patients')
  revalidatePath('/p/dashboard', 'layout')
  return {}
}

export type RecentPatientBookingItem = {
  id: string
  preferred_date: string | null
  preferred_time: string | null
  service_name: string | null
  status: BookingRequest['status']
}

/** Últimas consultas do mesmo paciente (por business_patient_id ou phone+nome). */
export async function getRecentBookingsForPatient(input: {
  businessPatientId?: string | null
  patientPhone?: string | null
  patientName?: string | null
  excludeBookingId?: string | null
  limit?: number
}): Promise<RecentPatientBookingItem[]> {
  const ctx = await resolveCallerCtx()
  if (!ctx) return []

  const limit = Math.min(Math.max(input.limit ?? 5, 1), 15)
  const supabase = await createClient()
  const excludeId = input.excludeBookingId?.trim() || null

  let query = supabase
    .from('booking_requests')
    .select('id, preferred_date, preferred_time, service_name, status')
    .eq('business_id', ctx.businessId)
    .order('preferred_date', { ascending: false })
    .order('preferred_time', { ascending: false })
    .limit(limit + (excludeId ? 1 : 0))

  query = scopeBookingRequestQuery(query, ctx)

  const patientId = input.businessPatientId?.trim() || null
  if (patientId) {
    query = query.eq('business_patient_id', patientId)
  } else {
    const phone = normalizeBrazilPhoneDigits(input.patientPhone ?? '')
    const name = normalizePatientDisplayName(input.patientName ?? '')
    if (!phone || !name) return []
    query = query.eq('patient_phone', phone).eq('patient_name', name)
  }

  const { data, error } = await query
  if (error || !data) return []

  return (data as RecentPatientBookingItem[])
    .filter((row) => !excludeId || row.id !== excludeId)
    .slice(0, limit)
}

/** Máximo de agendamentos na 1ª carga do workspace do paciente (histórico recente). */
const PATIENT_BOOKINGS_MAX_ROWS = 100

/**
 * Todos os agendamentos de UM paciente (por business_patient_id ou phone+nome),
 * sem depender de uma janela de datas nem do volume total de agendamentos do
 * negócio/profissional. Existe porque `getBookingRequestsInDateRange` busca a
 * lista inteira do negócio (sujeita ao limite de linhas do Postgres) e depois
 * filtra em memória — em negócios com muitos agendamentos no período, os mais
 * recentes de um paciente específico podem ficar de fora do corte.
 */
export async function getAllBookingsForPatient(opts: {
  /** Ignorado — businessId vem da sessão. */
  businessId?: string
  businessPatientId?: string | null
  patientPhone?: string | null
  patientName?: string | null
  professionalId?: string
  professionalIds?: string[]
  locationIds?: string[]
  statuses?: BookingRequest['status'][] | null
  listProfile?: BookingListProfile
  /** Teto de linhas (default PATIENT_BOOKINGS_MAX_ROWS). */
  limit?: number
}): Promise<BookingRequest[]> {
  return instrumentServerAction(
    'getAllBookingsForPatient',
    async () => {
      const auth = await resolveBookingListAuth({
        professionalId: opts.professionalId,
        professionalIds: opts.professionalIds,
        locationIds: opts.locationIds,
      })
      if (!auth) return []

      const { businessId, listScope: scope } = auth
      const businessPatientId = opts.businessPatientId?.trim() || null
      const phone = businessPatientId ? null : normalizeBrazilPhoneDigits(opts.patientPhone ?? '')
      const name = businessPatientId ? null : normalizePatientDisplayName(opts.patientName ?? '')
      if (!businessPatientId && (!phone || !name)) return []

      const statusList =
        opts.statuses ??
        (['pending', 'contacted', 'scheduled', 'done', 'late'] as BookingRequest['status'][])
      // agenda: inclui session_* necessários no workspace; reports omite sessão.
      const listProfile = opts.listProfile ?? 'agenda'
      const rowLimit = Math.min(
        Math.max(1, opts.limit ?? PATIENT_BOOKINGS_MAX_ROWS),
        PATIENT_BOOKINGS_MAX_ROWS,
      )

      const supabase = await createClient()
      const { rows, includeCheckedIn } = await runBookingListQuery((select) => {
        let query = applyBookingRequestsListScope(
          supabase
            .from('booking_requests')
            .select(select)
            .eq('business_id', businessId)
            .in('status', statusList)
            .order('preferred_date', { ascending: false })
            .order('preferred_time', { ascending: false, nullsFirst: false })
            .limit(rowLimit),
          scope,
        )
        query = businessPatientId
          ? query.eq('business_patient_id', businessPatientId)
          : query.eq('patient_phone', phone!).eq('patient_name', name!)
        return query as unknown as BookingListQueryBuilder
      }, listProfile)

      return rows.map((row) => mapBookingListRow(businessId, row, includeCheckedIn))
    },
    {
      context: () => ({
        businessPatientId: opts.businessPatientId ?? null,
        limit: opts.limit ?? PATIENT_BOOKINGS_MAX_ROWS,
        listProfile: opts.listProfile ?? 'agenda',
      }),
    },
  )
}

/**
 * Resolve telefone/nome a partir de uma chave legada (`phone:nome` ou só telefone),
 * sem carregar a lista geral do negócio. Usa amostra pequena filtrada por telefone.
 */
export async function findBookingIdentityByPhoneKey(opts: {
  /** Ignorado — businessId vem da sessão. */
  businessId?: string
  phoneDigits: string
  normalizedName?: string | null
}): Promise<{ patientPhone: string; patientName: string; businessPatientId: string | null } | null> {
  const auth = await resolveBookingListAuth()
  if (!auth) return null

  const { businessId, listScope } = auth
  const phoneDigits = opts.phoneDigits?.trim()
  if (!phoneDigits) return null

  const phoneCandidates = Array.from(
    new Set(
      [
        phoneDigits,
        normalizeBrazilPhoneDigits(phoneDigits),
        phoneDigits.startsWith('55') ? phoneDigits.slice(2) : `55${phoneDigits}`,
      ].filter(Boolean),
    ),
  )

  const supabase = await createClient()
  const query = applyBookingRequestsListScope(
    supabase
      .from('booking_requests')
      .select('patient_phone, patient_name, business_patient_id')
      .eq('business_id', businessId)
      .in('patient_phone', phoneCandidates)
      .order('created_at', { ascending: false })
      .limit(25),
    listScope,
  )

  const { data, error } = await query

  if (error || !data?.length) return null

  const normalizedName = opts.normalizedName?.trim() || null
  const match = normalizedName
    ? data.find((row) => patientNamesMatch(String(row.patient_name ?? ''), normalizedName))
    : data[0]

  if (!match?.patient_phone || !match?.patient_name) return null

  return {
    patientPhone: String(match.patient_phone),
    patientName: String(match.patient_name),
    businessPatientId: (match.business_patient_id as string | null) ?? null,
  }
}

export async function createCustomScheduledBooking(
  _prevState: CustomScheduleState,
  formData: FormData
): Promise<CustomScheduleState> {
  const supabase = await createClient()
  const ctx = await resolveCallerCtx()
  if (!ctx) return { error: 'Negócio não encontrado.' }

  const patientName = normalizePatientDisplayName((formData.get('patient_name') as string | null) ?? '')
  const contactPhoneAvailable = parseContactPhoneAvailableFlag(formData)
  const patientPhone = contactPhoneAvailable
    ? normalizeBrazilPhoneDigits((formData.get('patient_phone') as string | null) ?? '')
    : ''
  const preferredDate = (formData.get('preferred_date') as string | null)?.trim() ?? ''
  const preferredTime = (formData.get('preferred_time') as string | null)?.trim() ?? ''
  const serviceId = (formData.get('service_id') as string | null)?.trim() ?? ''
  const serviceName = (formData.get('service_name') as string | null)?.trim() ?? ''
  const serviceDurationMin = parseInt((formData.get('service_duration_min') as string | null) ?? '30', 10) || 30
  const locationId = (formData.get('location_id') as string | null)?.trim() ?? ''
  const locationName = (formData.get('location_name') as string | null)?.trim() ?? ''
  const requestedProfessionalId = (formData.get('professional_id') as string | null)?.trim() ?? ''
  const requestedProfessionalName = (formData.get('professional_name') as string | null)?.trim() ?? ''
  const notes = (formData.get('notes') as string | null)?.trim() ?? ''
  const patientConvenioRaw = formData.get('patient_convenio') as string | undefined
  const convenioCheck = validateOptionalPatientConvenio(patientConvenioRaw)
  if (!convenioCheck.ok) return { error: convenioCheck.error }
  const confirmOverrideBlocked =
    String(formData.get('confirm_override_blocked') ?? '').trim() === 'yes'

  const professionalId = ctx.linkedProfId ?? requestedProfessionalId
  const professionalName = requestedProfessionalName || null

  const profGate = assertOperationalProfessionalAllowed(ctx, professionalId)
  if (!profGate.ok) return { error: profGate.error }
  const locGate = assertOperationalLocationAllowed(ctx, locationId || null)
  if (!locGate.ok) return { error: locGate.error }

  if (!patientName) return { error: 'Informe o nome do paciente.' }
  if (contactPhoneAvailable && (!patientPhone || patientPhone.length < 12)) {
    return { error: 'Informe um telefone válido com DDD.' }
  }
  if (!serviceName) return { error: 'Selecione um serviço.' }
  if (!preferredDate) return { error: 'Selecione uma data.' }
  if (!preferredTime) return { error: 'Selecione um horário.' }
  if (!isValidHmTime(preferredTime.slice(0, 5))) {
    return { error: 'Informe um horário válido (ex.: 10:00 ou 10:20).' }
  }
  if (notes.length > 200) return { error: 'As observações devem ter no máximo 200 caracteres.' }
  if (locationId && !isValidUuid(locationId)) return { error: 'Unidade inválida.' }
  if (serviceId && !isValidUuid(serviceId)) return { error: 'Serviço inválido.' }
  if (professionalId && !isValidUuid(professionalId)) return { error: 'Profissional inválido.' }

  if (ctx.isSecretariado && professionalId && locationId) {
    const { secretariaConfiguredDayError } = await import(
      '@/lib/booking/secretaria-configured-day-guard'
    )
    const dayError = await secretariaConfiguredDayError({
      professionalId,
      locationId,
      isoDate: preferredDate,
      locationName,
    })
    if (dayError) return { error: dayError }
  }

  const patientCpfRaw = (formData.get('patient_cpf') as string | null)?.trim() ?? ''
  let cpfDigitsToSave: string | null = null
  if (patientCpfRaw) {
    const { normalizeCpfDigits } = await import('@/lib/patients/business-patient')
    const { isValidCPFDigits } = await import('@/lib/validation/br-tax-id')
    cpfDigitsToSave = normalizeCpfDigits(patientCpfRaw)
    if (!cpfDigitsToSave || !isValidCPFDigits(cpfDigitsToSave)) {
      return { error: 'CPF inválido.' }
    }
    const { data: cpfConflict } = await supabase
      .from('business_patients')
      .select('canonical_name')
      .eq('business_id', ctx.businessId)
      .eq('cpf_digits', cpfDigitsToSave)
      .maybeSingle()
    if (cpfConflict) {
      return {
        error: `CPF já cadastrado para ${cpfConflict.canonical_name}. Verifique o paciente ou unifique os cadastros.`,
      }
    }
  }

  const { normalizePatientCity } = await import('@/lib/patients/normalize-patient-name')
  const patientCityToSave = normalizePatientCity(
    (formData.get('patient_city') as string | null) ?? '',
  )

  const slotStart = timeToMins(preferredTime.slice(0, 5))
  const slotEnd = slotStart + serviceDurationMin
  const conflictQuery = supabase
    .from('booking_slots_public')
    .select('preferred_time, service_duration_min')
    .eq('business_id', ctx.businessId)
    .eq('preferred_date', preferredDate)

  if (locationId) conflictQuery.or(`location_id.eq.${locationId},location_id.is.null`)
  else conflictQuery.is('location_id', null)

  const { data: existing } = professionalId
    ? await conflictQuery.eq('professional_id', professionalId)
    : await conflictQuery

  const hasConflict = (existing ?? []).some(
    (row: { preferred_time: string | null; service_duration_min: number | null }) => {
      const bookedStart = timeToMins(String(row.preferred_time).slice(0, 5))
      const bookedDuration = row.service_duration_min ?? 30
      return slotStart < bookedStart + bookedDuration && bookedStart < slotEnd
    }
  )

  if (hasConflict) {
    return { error: 'Este horário não está mais disponível. Escolha outro horário.' }
  }

  const closedDay = await fetchApplicableClosedDateRow(supabase, {
    businessId: ctx.businessId,
    date: preferredDate,
    locationId: locationId || null,
    professionalIdForMatch:
      professionalId && isValidUuid(professionalId) ? professionalId : undefined,
  })
  const blockedAdHoc = await isPreferredTimeBlockedByScheduleBlocks(supabase, {
    businessId: ctx.businessId,
    preferredDate,
    slotStart,
    slotEnd,
    locationId: locationId || null,
    professionalId: professionalId || null,
  })
  if ((closedDay || blockedAdHoc) && !confirmOverrideBlocked) {
    return {
      error:
        'Este dia ou horário está marcado como fechado ou bloqueado na agenda. Marque a confirmação no formulário para registrar mesmo assim.',
    }
  }

  // Soft-confirm no client: horário da grade/manual fora do expediente exige checkbox.
  if (
    professionalId &&
    isValidUuid(professionalId) &&
    locationId &&
    isValidUuid(locationId) &&
    !confirmOverrideBlocked
  ) {
    const todayForOverride = new Date()
    todayForOverride.setHours(0, 0, 0, 0)
    const todayYmdForOverride = `${todayForOverride.getFullYear()}-${String(todayForOverride.getMonth() + 1).padStart(2, '0')}-${String(todayForOverride.getDate()).padStart(2, '0')}`

    const [{ data: profSchedulesRaw }, { data: profAnchorRow }, { data: dayOverridesRaw }, { data: futureAtLocRaw }] =
      await Promise.all([
        supabase
          .from('professional_schedules')
          .select(
            'day_of_week, start_time, end_time, segment_index, break_start, break_end, location_id, fortnight_phase, schedule_cycle_weeks',
          )
          .eq('professional_id', professionalId)
          .order('day_of_week')
          .order('segment_index'),
        supabase
          .from('business_professionals')
          .select('fortnight_anchor_date')
          .eq('id', professionalId)
          .maybeSingle(),
        supabase
          .from('professional_schedule_overrides')
          .select(
            'id, business_id, professional_id, location_id, override_date, segment_index, start_time, end_time, break_start, break_end, note, is_day_block',
          )
          .eq('professional_id', professionalId)
          .eq('override_date', preferredDate)
          .order('segment_index'),
        supabase
          .from('professional_schedule_overrides')
          .select(
            'id, business_id, professional_id, location_id, override_date, segment_index, start_time, end_time, break_start, break_end, note, is_day_block',
          )
          .eq('professional_id', professionalId)
          .eq('location_id', locationId)
          .eq('is_day_block', false)
          .gte('override_date', todayYmdForOverride)
          .limit(5),
      ])

    const byId = new Map<string, ScheduleOverrideDTO>()
    for (const row of [...(dayOverridesRaw ?? []), ...(futureAtLocRaw ?? [])] as ScheduleOverrideDTO[]) {
      byId.set(row.id, row)
    }
    const scheduleOverrides = [...byId.values()]

    const anchorRaw = profAnchorRow?.fortnight_anchor_date
    const ranges = resolveWorkingRangesForManualBooking({
      selectedDate: preferredDate,
      selectedLocationId: locationId,
      professionalId,
      scheduleRows: (profSchedulesRaw ?? []) as Parameters<
        typeof resolveWorkingRangesForManualBooking
      >[0]['scheduleRows'],
      anchorYmd: anchorRaw != null ? String(anchorRaw).slice(0, 10) : null,
      scheduleOverrides,
    })

    if (
      ranges.length > 0 &&
      !isAppointmentWithinWorkingRanges(preferredTime.slice(0, 5), serviceDurationMin, ranges)
    ) {
      return {
        error:
          'O horário escolhido está fora do expediente configurado. Marque a confirmação no formulário para registrar mesmo assim.',
      }
    }
  }

  const insertPayload = {
    business_id: ctx.businessId,
    patient_name: patientName,
    patient_phone: patientPhone,
    contact_phone_available: contactPhoneAvailable,
    preferred_date: preferredDate,
    preferred_time: preferredTime,
    service_id: serviceId || null,
    service_name: serviceName,
    service_duration_min: serviceDurationMin,
    professional_id: professionalId || null,
    professional_name: professionalName,
    location_id: locationId || null,
    location_name: locationName || null,
    notes: notes || null,
    patient_convenio: convenioCheck.value,
    status: 'scheduled',
    booking_source: 'dashboard_scheduled' as const,
  }

  let { data: insertedBooking, error } = await supabase
    .from('booking_requests')
    .insert(insertPayload)
    .select('id')
    .single()

  if (error && /booking_source/i.test(error.message)) {
    const { booking_source: _drop, ...withoutSource } = insertPayload
    const retry = await supabase
      .from('booking_requests')
      .insert(withoutSource)
      .select('id')
      .single()
    insertedBooking = retry.data
    error = retry.error
  }

  if (error && /location_id|location_name/i.test(error.message)) {
    const fallback = await supabase
      .from('booking_requests')
      .insert({
        business_id: ctx.businessId,
        patient_name: patientName,
        patient_phone: patientPhone,
        contact_phone_available: contactPhoneAvailable,
        preferred_date: preferredDate,
        preferred_time: preferredTime,
        service_id: serviceId || null,
        service_name: serviceName,
        service_duration_min: serviceDurationMin,
        professional_id: professionalId || null,
        professional_name: professionalName,
        notes: notes || null,
        patient_convenio: convenioCheck.value,
        status: 'scheduled',
        booking_source: 'dashboard_scheduled',
      })
      .select('id')
      .single()
    insertedBooking = fallback.data
    error = fallback.error
  }

  if (error) {
    console.error('[createCustomScheduledBooking]', error.message)
    return { error: 'Não foi possível criar o agendamento. Tente novamente.' }
  }

  const linked = await ensureBookingBusinessPatientLinkedDetailed(
    insertedBooking!.id,
    ctx.businessId,
    patientPhone,
    patientName,
    contactPhoneAvailable,
  )
  const linkedPatientId = linked?.id ?? null

  if (cpfDigitsToSave && linkedPatientId) {
    await supabase
      .from('business_patients')
      .update({ cpf_digits: cpfDigitsToSave, updated_at: new Date().toISOString() })
      .eq('id', linkedPatientId)
      .eq('business_id', ctx.businessId)
  }

  if (patientCityToSave && linkedPatientId) {
    await supabase
      .from('business_patients')
      .update({ city: patientCityToSave, updated_at: new Date().toISOString() })
      .eq('id', linkedPatientId)
      .eq('business_id', ctx.businessId)
  }

  if (linkedPatientId) {
    const {
      data: { user: actor },
    } = await supabase.auth.getUser()
    const {
      recordPatientActivityEvent,
      summaryBookingCreated,
      summaryPatientRegistered,
    } = await import('@/lib/patients/patient-activity-log')
    if (linked?.created) {
      void recordPatientActivityEvent({
        businessId: ctx.businessId,
        businessPatientId: linkedPatientId,
        eventType: 'patient_registered',
        summary: summaryPatientRegistered('booking'),
        actorKind: 'user',
        actorUserId: actor?.id ?? null,
        bookingRequestId: insertedBooking!.id,
        metadata: { register_source: 'booking', source: 'dashboard_scheduled' },
      })
    }
    void recordPatientActivityEvent({
      businessId: ctx.businessId,
      businessPatientId: linkedPatientId,
      eventType: 'booking_created',
      summary: summaryBookingCreated('dashboard_scheduled'),
      actorKind: 'user',
      actorUserId: actor?.id ?? null,
      bookingRequestId: insertedBooking!.id,
      metadata: { source: 'dashboard_scheduled' },
    })
  }

  await completeActiveRecallsForPatient({
    businessId: ctx.businessId,
    patientPhone,
    professionalId: professionalId || null,
  })

  revalidatePath('/p/dashboard/agenda')
  revalidatePath('/p/dashboard/home')
  revalidatePath('/p/dashboard/patients')
  revalidatePath('/p/dashboard', 'layout')
  return { success: true }
}

export type WalkInSessionInput = {
  patient_name: string
  patient_phone: string
  contact_phone_available?: boolean
  /** Cidade do paciente (opcional; salva no cadastro canônico). */
  patient_city?: string
  service_id?: string
  service_name: string
  service_duration_min?: number
  professional_id?: string
  professional_name?: string
  location_id?: string
  location_name?: string
  notes?: string
}

export type WalkInSessionResult =
  | { success: true; bookingId: string }
  | { error: string }

/** Atendimento avulso: cria booking sem data/hora, com check-in e sessão já iniciados. */
export async function createWalkInAndStartSession(
  input: WalkInSessionInput,
): Promise<WalkInSessionResult> {
  const ctx = await resolveCallerCtx()
  if (!ctx) return { error: 'Negócio não encontrado.' }
  if (ctx.isSecretariado) {
    return { error: 'Atender agora é exclusivo do profissional.' }
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Sessão expirada.' }

  const patientName = normalizePatientDisplayName(input.patient_name ?? '')
  const contactPhoneAvailable = input.contact_phone_available !== false
  const patientPhone = contactPhoneAvailable
    ? normalizeBrazilPhoneDigits(input.patient_phone ?? '')
    : ''
  const serviceName = input.service_name?.trim() ?? ''
  const serviceId = input.service_id?.trim() ?? ''
  const serviceDurationMin = input.service_duration_min ?? 30
  const requestedProfessionalId = input.professional_id?.trim() ?? ''
  const requestedProfessionalName = input.professional_name?.trim() ?? ''
  const locationId = input.location_id?.trim() ?? ''
  const locationName = input.location_name?.trim() ?? ''
  const notes = input.notes?.trim() ?? ''

  const professionalId = ctx.linkedProfId ?? requestedProfessionalId
  const professionalName = requestedProfessionalName || null

  const profGate = assertOperationalProfessionalAllowed(ctx, professionalId)
  if (!profGate.ok) return { error: profGate.error }
  const locGate = assertOperationalLocationAllowed(ctx, locationId || null)
  if (!locGate.ok) return { error: locGate.error }

  if (!patientName) return { error: 'Informe o nome do paciente.' }
  if (contactPhoneAvailable && (!patientPhone || patientPhone.length < 12)) {
    return { error: 'Informe um telefone válido com DDD.' }
  }
  if (!serviceName) return { error: 'Selecione um serviço.' }
  if (notes.length > 200) return { error: 'As observações devem ter no máximo 200 caracteres.' }
  if (locationId && !isValidUuid(locationId)) return { error: 'Unidade inválida.' }
  if (serviceId && !isValidUuid(serviceId)) return { error: 'Serviço inválido.' }
  if (professionalId && !isValidUuid(professionalId)) return { error: 'Profissional inválido.' }

  let resolvedServiceName = serviceName
  let resolvedServiceDurationMin = serviceDurationMin

  if (serviceId) {
    const { data: serviceRow } = await supabase
      .from('business_services')
      .select('id, name, duration_min, is_active')
      .eq('business_id', ctx.businessId)
      .eq('id', serviceId)
      .maybeSingle()

    if (!serviceRow || !serviceRow.is_active) {
      return { error: 'Serviço inválido.' }
    }

    if (professionalId && isValidUuid(professionalId)) {
      const serviceLinks = await (
        await import('./professionals')
      ).getPublicProfessionalServiceLinks([professionalId])
      if (
        !isProfessionalLinkedToServiceAtLocation(
          professionalId,
          serviceId,
          locationId || null,
          serviceLinks,
        )
      ) {
        return { error: 'Serviço indisponível para este profissional nesta unidade.' }
      }
    }

    resolvedServiceName = serviceRow.name
    resolvedServiceDurationMin = serviceRow.duration_min ?? 30
  }

  let existingQuery = supabase
    .from('booking_requests')
    .select('id')
    .eq('business_id', ctx.businessId)
    .not('session_started_at', 'is', null)
    .is('session_ended_at', null)
    .is('session_paused_at', null)
    .neq('status', 'done')
    .limit(1)
  existingQuery = scopeBookingRequestQuery(existingQuery, ctx)
  const { data: existing } = await existingQuery.maybeSingle()
  if (existing) {
    return { error: 'Já existe uma sessão em andamento. Encerre-a ou pause-a antes de iniciar outra.' }
  }

  const now = new Date().toISOString()

  const today = getTodayDateSaoPaulo()
  let reusableQuery = supabase
    .from('booking_requests')
    .select('id, patient_name, patient_phone, business_patient_id, preferred_time, checked_in_at')
    .eq('business_id', ctx.businessId)
    .eq('preferred_date', today)
    .neq('status', 'cancelled')
    .neq('status', 'done')
    .is('session_started_at', null)
    .is('session_ended_at', null)
  if (professionalId) reusableQuery = reusableQuery.eq('professional_id', professionalId)
  reusableQuery = scopeBookingRequestQuery(reusableQuery, ctx)
  const { data: reusableRows } = await reusableQuery
  const matchedReusable = (reusableRows ?? []).filter((row) =>
    matchesWalkInPatient(row, { name: patientName, phone: patientPhone }),
  )
  const reusedId = pickClosestScheduledBookingId(matchedReusable, getNowTimeHmSaoPaulo())
  if (reusedId) {
    const reusedRow = matchedReusable.find((row) => row.id === reusedId)
    let startReusableQuery = supabase
      .from('booking_requests')
      .update({
        session_started_at: now,
        session_ended_at: null,
        session_paused_at: null,
        session_pause_accumulated_seconds: 0,
        pre_attendance_ready_at: null,
        pre_attendance_ready_by: null,
        session_controller_user_id: user.id,
        session_controller_at: now,
        checked_in_at: reusedRow?.checked_in_at ?? now,
      })
      .eq('id', reusedId)
      .eq('business_id', ctx.businessId)
      .is('session_started_at', null)
    startReusableQuery = scopeBookingRequestQuery(startReusableQuery, ctx)
    const { data: startedReusable } = await startReusableQuery.select('id').maybeSingle()
    if (startedReusable?.id) {
      const linkedReusable = await ensureBookingBusinessPatientLinkedDetailed(
        startedReusable.id as string,
        ctx.businessId,
        patientPhone,
        patientName,
        contactPhoneAvailable,
      )
      if (linkedReusable) {
        const { recordPatientActivityEvent, summaryPatientRegistered } = await import(
          '@/lib/patients/patient-activity-log'
        )
        if (linkedReusable.created) {
          void recordPatientActivityEvent({
            businessId: ctx.businessId,
            businessPatientId: linkedReusable.id,
            eventType: 'patient_registered',
            summary: summaryPatientRegistered('booking'),
            actorKind: 'user',
            actorUserId: user.id,
            bookingRequestId: startedReusable.id as string,
            metadata: { register_source: 'booking', source: 'walk_in' },
          })
        }
        void recordPatientActivityEvent({
          businessId: ctx.businessId,
          businessPatientId: linkedReusable.id,
          eventType: 'booking_checked_in',
          summary: 'Atender agora (agendamento do dia reutilizado)',
          actorKind: 'user',
          actorUserId: user.id,
          bookingRequestId: startedReusable.id as string,
          metadata: { source: 'walk_in', reused_existing_booking: true },
        })
      }
      await completeActiveRecallsForPatient({
        businessId: ctx.businessId,
        patientPhone,
        professionalId: professionalId || null,
      })
      revalidatePath('/p/dashboard/agenda')
      revalidatePath('/p/dashboard/home')
      revalidatePath('/p/dashboard/session')
      revalidatePath('/p/dashboard/patients')
      revalidatePath(`/p/atendimento/${startedReusable.id}`)
      revalidatePath('/p/dashboard', 'layout')
      return { success: true, bookingId: startedReusable.id as string }
    }
  }

  const agendaSlot = deriveAgendaSlotFromSessionTimestamps(now, now)
  const preferred_date = agendaSlot?.preferred_date ?? null
  const preferred_time = agendaSlot?.preferred_time ?? null

  const insertPayload = {
    business_id: ctx.businessId,
    patient_name: patientName,
    patient_phone: patientPhone,
    contact_phone_available: contactPhoneAvailable,
    preferred_date,
    preferred_time,
    service_id: serviceId || null,
    service_name: resolvedServiceName,
    service_duration_min: resolvedServiceDurationMin,
    professional_id: professionalId || null,
    professional_name: professionalName,
    location_id: locationId || null,
    location_name: locationName || null,
    notes: notes || null,
    status: 'scheduled' as const,
    checked_in_at: now,
    session_started_at: now,
    session_ended_at: null,
    session_paused_at: null,
    session_pause_accumulated_seconds: 0,
    pre_attendance_ready_at: null,
    pre_attendance_ready_by: null,
    session_controller_user_id: user.id,
    session_controller_at: now,
    booking_source: 'walk_in' as const,
  }

  let { data: inserted, error } = await supabase
    .from('booking_requests')
    .insert(insertPayload)
    .select('id')
    .maybeSingle()

  if (error && /booking_source/i.test(error.message)) {
    const { booking_source: _drop, ...withoutSource } = insertPayload
    const retry = await supabase
      .from('booking_requests')
      .insert(withoutSource)
      .select('id')
      .maybeSingle()
    inserted = retry.data
    error = retry.error
  }

  if (error && /location_id|location_name/i.test(error.message)) {
    const fallback = await supabase
      .from('booking_requests')
      .insert({
        business_id: ctx.businessId,
        patient_name: patientName,
        patient_phone: patientPhone,
        contact_phone_available: contactPhoneAvailable,
        preferred_date,
        preferred_time,
        service_id: serviceId || null,
        service_name: resolvedServiceName,
        service_duration_min: resolvedServiceDurationMin,
        professional_id: professionalId || null,
        professional_name: professionalName,
        notes: notes || null,
        status: 'scheduled',
        checked_in_at: now,
        session_started_at: now,
        session_ended_at: null,
        session_paused_at: null,
        session_pause_accumulated_seconds: 0,
        pre_attendance_ready_at: null,
        pre_attendance_ready_by: null,
        session_controller_user_id: user.id,
        session_controller_at: now,
        booking_source: 'walk_in',
      })
      .select('id')
      .maybeSingle()
    inserted = fallback.data
    error = fallback.error
  }

  if (error || !inserted?.id) {
    return { error: 'Não foi possível iniciar o atendimento.' }
  }

  const linked = await ensureBookingBusinessPatientLinkedDetailed(
    inserted.id as string,
    ctx.businessId,
    patientPhone,
    patientName,
    contactPhoneAvailable,
  )
  const linkedPatientId = linked?.id ?? null

  const { normalizePatientCity } = await import('@/lib/patients/normalize-patient-name')
  const patientCity = normalizePatientCity(input.patient_city)
  if (patientCity && linkedPatientId) {
    await supabase
      .from('business_patients')
      .update({ city: patientCity, updated_at: new Date().toISOString() })
      .eq('id', linkedPatientId)
      .eq('business_id', ctx.businessId)
  }

  if (linkedPatientId) {
    const {
      recordPatientActivityEvent,
      summaryBookingCreated,
      summaryPatientRegistered,
    } = await import('@/lib/patients/patient-activity-log')
    if (linked?.created) {
      void recordPatientActivityEvent({
        businessId: ctx.businessId,
        businessPatientId: linkedPatientId,
        eventType: 'patient_registered',
        summary: summaryPatientRegistered('booking'),
        actorKind: 'user',
        actorUserId: user.id,
        bookingRequestId: inserted.id as string,
        metadata: { register_source: 'booking', source: 'walk_in' },
      })
    }
    void recordPatientActivityEvent({
      businessId: ctx.businessId,
      businessPatientId: linkedPatientId,
      eventType: 'booking_created',
      summary: summaryBookingCreated('walk_in'),
      actorKind: 'user',
      actorUserId: user.id,
      bookingRequestId: inserted.id as string,
      metadata: { source: 'walk_in' },
    })
    void recordPatientActivityEvent({
      businessId: ctx.businessId,
      businessPatientId: linkedPatientId,
      eventType: 'booking_checked_in',
      summary: 'Check-in / atendimento iniciado (atender agora)',
      actorKind: 'user',
      actorUserId: user.id,
      bookingRequestId: inserted.id as string,
      metadata: { source: 'walk_in' },
    })
  }

  await completeActiveRecallsForPatient({
    businessId: ctx.businessId,
    patientPhone,
    professionalId: professionalId || null,
  })

  revalidatePath('/p/dashboard/agenda')
  revalidatePath('/p/dashboard/home')
  revalidatePath('/p/dashboard/session')
  revalidatePath('/p/dashboard/patients')

  return { success: true, bookingId: inserted.id as string }
}
