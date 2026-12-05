import 'server-only'

// Fetchers para unstable_cache — só createAdminClient; escopo validado fora. Ver unstable-cache.mdc

import type { SupabaseClient } from '@supabase/supabase-js'

import type { BillingMonthSummary } from '@/lib/actions/billing-analytics'
import { getBillingMonthSummaryWithAdminClient } from '@/lib/actions/billing-analytics'
import type { TodayBooking } from '@/lib/actions/booking-request'
import type { ProfessionalSummary } from '@/lib/actions/professionals'
import { getTodayDateSaoPaulo } from '@/lib/date/brazil-today'
import { businessOwnerHasFeature } from '@/lib/plans/plan-gates'
import { professionalOneLineLabel, normalizePracticeAreas } from '@/lib/professional-display'
import { createAdminClient } from '@/lib/db-client/admin'

const TODAY_BOOKINGS_SELECT =
  'id, patient_name, patient_phone, business_patient_id, preferred_date, preferred_time, service_name, professional_id, professional_name, status, checked_in_at, session_started_at, session_ended_at, session_paused_at, session_pause_accumulated_seconds, pre_attendance_ready_at, pre_attendance_ready_by, session_controller_user_id, session_controller_at'

const TODAY_BOOKINGS_SELECT_LEGACY =
  'id, patient_name, patient_phone, business_patient_id, preferred_date, preferred_time, service_name, professional_id, professional_name, status, session_started_at, session_ended_at, session_paused_at, session_pause_accumulated_seconds, pre_attendance_ready_at, pre_attendance_ready_by, session_controller_user_id, session_controller_at'

function isMissingCheckedInAtColumn(error: { message?: string } | null): boolean {
  return Boolean(error?.message?.toLowerCase().includes('checked_in_at'))
}

function mapTodayBookingRow(row: Record<string, unknown>): TodayBooking {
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

async function fetchTodayBookingsWithClient(
  supabase: SupabaseClient,
  businessId: string,
): Promise<TodayBooking[]> {
  const today = getTodayDateSaoPaulo()

  const { data, error } = await supabase
    .from('booking_requests')
    .select(TODAY_BOOKINGS_SELECT)
    .eq('business_id', businessId)
    .eq('preferred_date', today)
    .order('preferred_time', { ascending: true })

  if (isMissingCheckedInAtColumn(error)) {
    const { data: legacyData } = await supabase
      .from('booking_requests')
      .select(TODAY_BOOKINGS_SELECT_LEGACY)
      .eq('business_id', businessId)
      .eq('preferred_date', today)
      .order('preferred_time', { ascending: true })

    return (legacyData ?? []).map((row) => ({
      ...mapTodayBookingRow(row as Record<string, unknown>),
      checked_in_at: null,
    }))
  }

  if (error) return []
  return (data ?? []).map((row) => mapTodayBookingRow(row as Record<string, unknown>))
}

async function fetchProfessionalsWithClient(
  supabase: SupabaseClient,
  businessId: string,
): Promise<ProfessionalSummary[]> {
  const { data } = await supabase
    .from('business_professionals')
    .select('id, name, profession, practice_areas, specialty, avatar_url')
    .eq('business_id', businessId)
    .eq('is_active', true)
    .is('deleted_at', null)
    .order('name')

  return ((data ?? []) as Array<{
    id: string
    name: string
    profession: string | null
    practice_areas: unknown
    specialty: string | null
    avatar_url: string | null
  }>).map((row) => ({
    id: row.id,
    name: row.name,
    profession: row.profession ?? null,
    practice_areas: normalizePracticeAreas(row.practice_areas),
    specialty: professionalOneLineLabel(
      row.profession,
      normalizePracticeAreas(row.practice_areas),
      row.specialty,
    ),
    avatar_url: row.avatar_url,
  }))
}

async function fetchSetupCountsWithClient(
  supabase: SupabaseClient,
  businessId: string,
): Promise<{ locationsCount: number; servicesCount: number }> {
  const [locationsRes, servicesRes] = await Promise.all([
    supabase
      .from('business_locations')
      .select('id', { count: 'exact', head: true })
      .eq('business_id', businessId),
    supabase
      .from('business_services')
      .select('id', { count: 'exact', head: true })
      .eq('business_id', businessId)
      .eq('is_active', true),
  ])

  return {
    locationsCount: locationsRes.count ?? 0,
    servicesCount: servicesRes.count ?? 0,
  }
}

async function fetchOverdueRecallCountWithClient(
  supabase: SupabaseClient,
  businessId: string,
): Promise<number> {
  const hasFeature = await businessOwnerHasFeature(businessId, 'return_reminders')
  if (!hasFeature) return 0

  const today = getTodayDateSaoPaulo()
  const { count } = await supabase
    .from('consultation_recalls')
    .select('id', { count: 'exact', head: true })
    .eq('business_id', businessId)
    .in('status', ['scheduled', 'due'])
    .lte('due_date', today)

  return count ?? 0
}

/** Home B — admin client para unstable_cache (escopo validado fora do cache). */
export async function fetchTodayBookingsForOverview(businessId: string): Promise<TodayBooking[]> {
  return fetchTodayBookingsWithClient(createAdminClient(), businessId)
}

export async function fetchProfessionalsForOverview(businessId: string): Promise<ProfessionalSummary[]> {
  return fetchProfessionalsWithClient(createAdminClient(), businessId)
}

export async function fetchSetupCountsForOverview(
  businessId: string,
): Promise<{ locationsCount: number; servicesCount: number }> {
  return fetchSetupCountsWithClient(createAdminClient(), businessId)
}

export async function fetchOverdueRecallCountForOverview(businessId: string): Promise<number> {
  return fetchOverdueRecallCountWithClient(createAdminClient(), businessId)
}

export async function fetchBillingMonthSummaryForOverview(
  businessId: string,
  monthYm: string,
): Promise<BillingMonthSummary> {
  return getBillingMonthSummaryWithAdminClient({ businessId, monthYm })
}
