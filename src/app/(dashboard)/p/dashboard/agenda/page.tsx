import { getBookingRequestsInDateRange, getActiveSession } from '@/lib/actions/booking-request'
import {
  getProfessionalDefaultCalendarViewMap,
  getPublicProfessionalClosedWeekdays,
  getPublicProfessionalClosedWeekdaysForLocations,
  getPublicProfessionalRotationContext,
  getPublicProfessionalServiceLinks,
} from '@/lib/actions/professionals'
import { getPublicSchedule, getPublicSchedulesForLocations } from '@/lib/actions/schedule'
import { createAdminClient } from '@/lib/db-client/admin'
import { createClient } from '@/lib/db-client/server'
import { redirect } from 'next/navigation'
import { getPDashboardOperationalScope } from '@/lib/dashboard/p-dashboard-operational-scope'
import {
  professionalIdsForPDashboardAgenda,
} from '@/lib/dashboard/p-dashboard-scope'
import { redirectIfSecretariadoModuleDenied } from '@/lib/dashboard/p-dashboard-route-guards'
import { AgendaCalendar } from './AgendaCalendarLoader'
import { normalizePracticeAreas, professionalOneLineLabel } from '@/lib/professional-display'
import type { PublicSchedule } from '@/lib/actions/schedule'
import { getScheduleBlocksForDashboardDateRange } from '@/lib/actions/schedule-blocks'
import { getPublicOverrideSchedulingContext, getScheduleOverridesForDashboardDateRange } from '@/lib/actions/schedule-overrides'
import { attachServiceLocationIds } from '@/lib/actions/services'
import { getCheckoutReturnReminderOptionsBatch } from '@/lib/actions/return-reminders'
import {
  buildLocationProfessionalsMap,
  getProfessionalIdsWithSchedule,
} from '@/lib/booking/campaign-link-matrix'
import { agendaInitialBufferRange } from '@/lib/booking/agenda-visible-range'

export const metadata = { title: 'Agenda — KLIEEN' }

export default async function AgendaPage() {
  const supabase = await createClient()
  const operational = await getPDashboardOperationalScope()
  if (!operational) redirect('/home/register-business')
  redirectIfSecretariadoModuleDenied(operational.scope, 'p_agenda')

  const { scope, dataScope, effectiveProfessionalId } = operational
  const { businessId, isSecretariado, linkedProf, actingAsLinked } = scope
  // Quem não é dono não lê serviço oculto da vitrine pela policy pública.
  const catalogDb = actingAsLinked || isSecretariado ? createAdminClient() : supabase
  const assistedProfIds = new Set(
    isSecretariado ? linkedProf!.assistedProfessionals.map((p) => p.id) : [],
  )
  const allowedLocationIds = dataScope.locationIds

  const prefetchProfIds = isSecretariado
    ? linkedProf!.assistedProfessionals.map((p) => p.id)
    : effectiveProfessionalId
      ? [effectiveProfessionalId]
      : null

  const profQuery = supabase
    .from('business_professionals')
    .select('id, name, profession, practice_areas, specialty, avatar_url')
    .eq('business_id', businessId)
    .eq('is_active', true)
    .is('deleted_at', null)
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true })

  const navScope = dataScope
  const secretariaLocationIds = isSecretariado ? linkedProf!.agendaLocationIds : []
  const requestsScope = isSecretariado
    ? {
        businessId,
        professionalIds: linkedProf!.assistedProfessionals.map((p) => p.id),
        locationIds: secretariaLocationIds,
      }
    : navScope

  const [
    { data: rawServices },
    { data: rawProfessionals },
    { data: locations },
    schedule,
    defaultCalendarViewByProfessionalId,
    activeSession,
  ] = await Promise.all([
    catalogDb
      .from('business_services')
      .select('id, name, duration_min, price_cents, image_url, location_id')
      .eq('business_id', businessId)
      .eq('is_active', true)
      .order('sort_order', { ascending: true })
      .order('name', { ascending: true }),
    prefetchProfIds && prefetchProfIds.length > 0
      ? profQuery.in('id', prefetchProfIds)
      : profQuery,
    supabase
      .from('business_locations')
      .select('id, name, address_city, is_main, is_active')
      .eq('business_id', businessId)
      .order('is_main', { ascending: false })
      .order('created_at', { ascending: true }),
    getPublicSchedule(businessId),
    isSecretariado
      ? getProfessionalDefaultCalendarViewMap(businessId).then((map) => {
          const filtered: Record<string, 'week' | 'month'> = {}
          for (const id of assistedProfIds) {
            if (map[id]) filtered[id] = map[id]
          }
          return filtered
        })
      : linkedProf
        ? Promise.resolve({
            [linkedProf.professionalId]: linkedProf.default_calendar_view,
          } as Record<string, 'week' | 'month'>)
        : scope.ownedBusiness
          ? getProfessionalDefaultCalendarViewMap(businessId)
          : Promise.resolve({} as Record<string, 'week' | 'month'>),
    getActiveSession(),
  ])

  const initialLayout: 'week' | 'month' =
    (effectiveProfessionalId
      ? defaultCalendarViewByProfessionalId[effectiveProfessionalId]
      : undefined) ??
    (linkedProf && !isSecretariado ? linkedProf.default_calendar_view : undefined) ??
    'week'
  const bookingRange = agendaInitialBufferRange()

  const requests = await getBookingRequestsInDateRange({
    businessId,
    professionalId: requestsScope.professionalId,
    professionalIds: requestsScope.professionalIds,
    locationIds: requestsScope.locationIds,
    dateFrom: bookingRange.dateFrom,
    dateTo: bookingRange.dateTo,
    // Enrichment WhatsApp após paint (AgendaCalendar), para não atrasar o first paint.
    includeConfirmationStatus: false,
  })

  const allActiveProfIds = (rawProfessionals ?? []).map((professional) => professional.id)
  const scopedProfIds = professionalIdsForPDashboardAgenda(scope, allActiveProfIds)
  const locationListRaw = (locations ?? []).filter((loc) => loc.is_active)
  const locationList =
    isSecretariado && secretariaLocationIds.length > 0
      ? locationListRaw.filter((loc) => secretariaLocationIds.includes(loc.id))
      : locationListRaw

  const locationIds = locationList.map((l) => l.id)

  const [
    workingScheduleRowsResult,
    locationSchedules,
    professionalServiceLinks,
    professionalClosedWeekdays,
    locationProfessionalClosedWeekdays,
    professionalRotationContext,
    overrideSchedulingContext,
  ] = await Promise.all([
    supabase
      .from('professional_schedules')
      .select('professional_id, location_id')
      .in('professional_id', scopedProfIds.length > 0 ? scopedProfIds : ['']),
    locationIds.length > 0
      ? getPublicSchedulesForLocations(businessId, locationIds)
      : Promise.resolve({} as Record<string, PublicSchedule>),
    getPublicProfessionalServiceLinks(scopedProfIds),
    getPublicProfessionalClosedWeekdays(scopedProfIds),
    locationIds.length > 0
      ? getPublicProfessionalClosedWeekdaysForLocations(scopedProfIds, locationIds)
      : Promise.resolve({} as Record<string, Record<string, number[]>>),
    getPublicProfessionalRotationContext(scopedProfIds),
    getPublicOverrideSchedulingContext(scopedProfIds),
  ])

  const workingScheduleRows = workingScheduleRowsResult.data ?? []

  const activeLocationIds = new Set(locationList.map((location) => location.id))
  const profIdsWithSchedule = getProfessionalIdsWithSchedule({
    workingScheduleRows,
    activeLocationIds,
    overrideLocationProfessionals: overrideSchedulingContext.locationProfessionals,
  })

  const professionals = (rawProfessionals ?? [])
    .filter((professional) => profIdsWithSchedule.has(professional.id))
    .filter((professional) =>
      isSecretariado
        ? assistedProfIds.has(professional.id)
        : !effectiveProfessionalId || professional.id === effectiveProfessionalId,
    )
    .map((p) => {
      const areas = normalizePracticeAreas((p as { practice_areas?: unknown }).practice_areas)
      const prof = (p as { profession?: string | null }).profession ?? null
      return {
        id: p.id,
        name: p.name,
        profession: prof,
        practice_areas: areas,
        specialty: professionalOneLineLabel(prof, areas, (p as { specialty?: string | null }).specialty ?? null),
        avatar_url: p.avatar_url,
      }
    })

  let locationProfessionals = buildLocationProfessionalsMap({
    workingScheduleRows: isSecretariado
      ? workingScheduleRows.filter(
          (row) => !row.professional_id || assistedProfIds.has(row.professional_id),
        )
      : workingScheduleRows,
    activeLocationIds,
    overrideLocationProfessionals: overrideSchedulingContext.locationProfessionals,
  })

  if (effectiveProfessionalId) {
    const filtered: Record<string, string[]> = {}
    for (const [locId, profIds] of Object.entries(locationProfessionals)) {
      const scoped = profIds.filter((id) => id === effectiveProfessionalId)
      if (scoped.length > 0) filtered[locId] = scoped
    }
    locationProfessionals = filtered
  }

  const services = await attachServiceLocationIds(catalogDb, rawServices ?? [])
  const scopedRequests = requests
  const [scheduleBlocksRaw, scheduleOverridesRaw, returnReminderOptionsByProfessionalId] = await Promise.all([
    getScheduleBlocksForDashboardDateRange(bookingRange.dateFrom, bookingRange.dateTo),
    getScheduleOverridesForDashboardDateRange(bookingRange.dateFrom, bookingRange.dateTo),
    getCheckoutReturnReminderOptionsBatch(professionals.map((p) => p.id)),
  ])
  const scheduleBlocks = isSecretariado
    ? scheduleBlocksRaw
    : allowedLocationIds && allowedLocationIds.length > 0
      ? scheduleBlocksRaw.filter(
          (b) => b.location_id == null || allowedLocationIds.includes(b.location_id),
        )
      : scheduleBlocksRaw
  const scheduleOverrides =
    allowedLocationIds && allowedLocationIds.length > 0
      ? scheduleOverridesRaw.filter((o) => allowedLocationIds.includes(o.location_id))
      : isSecretariado
        ? scheduleOverridesRaw.filter((o) => assistedProfIds.has(o.professional_id))
        : scheduleOverridesRaw

  const labelSource =
    isSecretariado && secretariaLocationIds.length > 0
      ? (locations ?? []).filter((loc) => secretariaLocationIds.includes(loc.id))
      : (locations ?? [])
  const agendaLocations = locationList.map((location) => ({
    id: location.id,
    name: location.name,
    is_main: location.is_main,
    address_city: location.address_city ?? null,
  }))
  const locationDirectory = labelSource.map((location) => ({
    id: location.id,
    name: location.name,
    address_city: location.address_city ?? null,
  }))

  const bookingListScope = {
    businessId,
    professionalId: requestsScope.professionalId,
    professionalIds: requestsScope.professionalIds,
    locationIds: requestsScope.locationIds,
  }

  return (
    <div className="h-full min-h-0 w-full flex flex-col">
      <AgendaCalendar
        requests={scopedRequests}
        defaultCalendarViewByProfessionalId={defaultCalendarViewByProfessionalId}
        businessId={businessId}
        scheduleBlocks={scheduleBlocks}
        scheduleOverrides={scheduleOverrides}
        initialDateRange={bookingRange}
        initialLayout={initialLayout}
        bookingListScope={bookingListScope}
        closedDates={schedule.closedDates}
        customScheduleOptions={{
          businessId,
          services,
          professionals,
          locations: agendaLocations,
          locationDirectory,
          closedWeekdays: schedule.closedWeekdays,
          closedDates: schedule.closedDates,
          scheduleBlocks,
          locationSchedules,
          professionalServiceLinks,
          professionalClosedWeekdays,
          locationProfessionalClosedWeekdays,
          locationProfessionals,
          professionalRotationContext,
          preferredProfessionalId: effectiveProfessionalId,
        }}
        activeSession={activeSession}
        returnReminderOptionsByProfessionalId={returnReminderOptionsByProfessionalId}
      />
    </div>
  )
}
