import 'server-only'

// Fetchers para unstable_cache — só createAdminClient; escopo validado fora. Ver unstable-cache.mdc

import type { SupabaseClient } from '@supabase/supabase-js'

import type { BookingRequest } from '@/lib/actions/booking-request'
import { BOOKING_REQUESTS_DATE_RANGE_MAX_DAYS } from '@/lib/booking/booking-requests-date-range'
import { createAdminClient } from '@/lib/db-client/admin'

const BOOKING_REQUEST_REPORTS_SELECT =
  'id, business_id, patient_name, patient_phone, business_patient_id, preferred_date, preferred_time, service_id, service_name, service_duration_min, location_id, location_name, professional_id, professional_name, notes, patient_convenio, status, created_at'

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/

function isValidIsoDateString(s: string): boolean {
  if (!ISO_DATE_RE.test(s)) return false
  const [y, m, d] = s.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d
}

function applyReportsScope<Q>(
  query: Q,
  opts: Pick<CachedBookingListScope, 'professionalId' | 'professionalIds'>,
): Q {
  let scoped = query as {
    eq: (column: string, value: string) => typeof scoped
    in: (column: string, values: string[]) => typeof scoped
  }
  if (opts.professionalId) {
    scoped = scoped.eq('professional_id', opts.professionalId)
  } else if (opts.professionalIds && opts.professionalIds.length > 0) {
    scoped = scoped.in('professional_id', opts.professionalIds)
  }
  return scoped as Q
}

function mapReportsBookingRow(businessId: string, row: Record<string, unknown>): BookingRequest {
  return {
    business_id: businessId,
    person_profile_id: null,
    checked_in_at: null,
    user_id: (row.user_id as string | null) ?? null,
    patient_birth_date: null,
    patient_address_cep: null,
    patient_address_logradouro: null,
    patient_address_numero: null,
    patient_address_complemento: null,
    patient_address_bairro: null,
    patient_address_cidade: null,
    patient_address_estado: null,
    session_started_at: null,
    session_ended_at: null,
    session_paused_at: null,
    session_pause_accumulated_seconds: 0,
    pre_attendance_ready_at: null,
    pre_attendance_ready_by: null,
    session_controller_user_id: null,
    session_controller_at: null,
    billing_was_charged: null,
    billing_amount_cents: null,
    billing_payment_method: null,
    billing_card_installments: null,
    billing_payment_splits: null,
    billing_notes: null,
    billing_updated_at: null,
    confirmation_whatsapp_failed: false,
    ...row,
  } as BookingRequest
}

export type CachedBookingListScope = {
  businessId: string
  professionalId?: string
  professionalIds?: string[]
  dateFrom: string
  dateTo: string
  statuses?: BookingRequest['status'][] | null
}

async function fetchBookingRequestsInDateRangeWithClient(
  supabase: SupabaseClient,
  opts: CachedBookingListScope,
): Promise<BookingRequest[]> {
  const { dateFrom, dateTo, statuses } = opts
  if (!isValidIsoDateString(dateFrom) || !isValidIsoDateString(dateTo)) return []
  if (dateFrom > dateTo) return []

  const fromParts = dateFrom.split('-').map(Number)
  const toParts = dateTo.split('-').map(Number)
  const fromUtc = Date.UTC(fromParts[0], fromParts[1] - 1, fromParts[2])
  const toUtc = Date.UTC(toParts[0], toParts[1] - 1, toParts[2])
  const spanDays = Math.floor((toUtc - fromUtc) / 86_400_000) + 1
  if (spanDays < 1 || spanDays > BOOKING_REQUESTS_DATE_RANGE_MAX_DAYS) return []

  const statusList =
    statuses ??
    (['pending', 'contacted', 'scheduled', 'done', 'late'] as BookingRequest['status'][])

  const query = applyReportsScope(
    supabase
      .from('booking_requests')
      .select(BOOKING_REQUEST_REPORTS_SELECT)
      .eq('business_id', opts.businessId)
      .gte('preferred_date', dateFrom)
      .lte('preferred_date', dateTo)
      .in('status', statusList)
      .order('preferred_date', { ascending: true })
      .order('preferred_time', { ascending: true, nullsFirst: false }),
    opts,
  )

  const { data, error } = await query
  if (error) return []

  return (data ?? []).map((row) => mapReportsBookingRow(opts.businessId, row as Record<string, unknown>))
}

/** Lista solicitações — admin client para unstable_cache (escopo validado fora do cache). */
export async function fetchBookingRequestsInDateRangeForCache(
  opts: CachedBookingListScope,
): Promise<BookingRequest[]> {
  return fetchBookingRequestsInDateRangeWithClient(createAdminClient(), opts)
}
