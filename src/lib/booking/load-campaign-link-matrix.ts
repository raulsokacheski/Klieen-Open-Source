import { getLocations } from '@/lib/actions/locations'
import {
  getPublicProfessionalServiceLinks,
  getPublicProfessionalClosedWeekdays,
  getPublicProfessionalClosedWeekdaysForLocation,
  getPublicProfessionalRotationContext,
} from '@/lib/actions/professionals'
import { getPublicOverrideSchedulingContext } from '@/lib/actions/schedule-overrides'
import { attachServiceLocationIds } from '@/lib/actions/services'
import { createClient } from '@/lib/db-client/server'
import {
  buildLocationProfessionalsMap,
  buildProfessionalOverrideOnlyAtLocation,
  buildWorkingWeekdaysFromScheduleRows,
  getProfessionalIdsWithSchedule,
  type CampaignLinkMatrix,
} from '@/lib/booking/campaign-link-matrix'
import { buildScheduleSlugRegistry } from '@/lib/booking/public-schedule-slug'
import { isPublicBookingRedirectLocation } from '@/lib/booking/public-booking-redirect'
import { onlyPublicBookableServices } from '@/lib/booking/public-bookable-service'

export async function loadCampaignLinkMatrix(
  businessId: string,
  options?: { professionalIds?: string[] },
): Promise<CampaignLinkMatrix> {
  const supabase = await createClient()

  const [locationRows, { data: rawProfessionals }, { data: rawServices }] = await Promise.all([
    getLocations(businessId),
    supabase
      .from('business_professionals')
      .select('id, name')
      .eq('business_id', businessId)
      .eq('is_active', true)
      .order('sort_order', { ascending: true })
      .order('name', { ascending: true }),
    onlyPublicBookableServices(
      supabase
        .from('business_services')
        .select('id, name, location_id, duration_min, price_cents, is_campaign_only')
        .eq('business_id', businessId),
    )
      .order('sort_order', { ascending: true })
      .order('name', { ascending: true }),
  ])

  const activeLocations = locationRows.filter((l) => l.is_active)
  const bookableLocations = activeLocations.filter((l) => !isPublicBookingRedirectLocation(l))
  const redirectOnlyLocations = activeLocations.filter((l) => isPublicBookingRedirectLocation(l))
  const activeLocationIds = new Set(bookableLocations.map((l) => l.id))

  let professionalRows = rawProfessionals ?? []
  if (options?.professionalIds?.length) {
    const allowed = new Set(options.professionalIds)
    professionalRows = professionalRows.filter((p) => allowed.has(p.id))
  }

  const allProfIds = professionalRows.map((p) => p.id)

  const [
    servicesWithLocations,
    { data: workingScheduleRows },
    overrideContext,
    links,
    professionalClosedWeekdays,
    locationProfClosedWeekdaysAll,
    professionalRotationContext,
  ] = await Promise.all([
    attachServiceLocationIds(supabase, rawServices ?? []),
    allProfIds.length > 0
      ? supabase
          .from('professional_schedules')
          .select('professional_id, location_id, day_of_week')
          .in('professional_id', allProfIds)
      : Promise.resolve({
          data: [] as { professional_id: string; location_id: string | null; day_of_week: number }[],
        }),
    getPublicOverrideSchedulingContext(allProfIds),
    getPublicProfessionalServiceLinks(allProfIds),
    getPublicProfessionalClosedWeekdays(allProfIds),
    Promise.all(
      bookableLocations.map(async (loc) => {
        const map = await getPublicProfessionalClosedWeekdaysForLocation(allProfIds, loc.id)
        return [loc.id, map] as const
      }),
    ),
    getPublicProfessionalRotationContext(allProfIds),
  ])

  const scheduleRows = workingScheduleRows ?? []

  const locationProfessionals = buildLocationProfessionalsMap({
    workingScheduleRows: scheduleRows,
    activeLocationIds,
    overrideLocationProfessionals: overrideContext.locationProfessionals,
  })

  const { global: professionalWorkingWeekdays, byLocation: locationProfessionalWorkingWeekdays } =
    buildWorkingWeekdaysFromScheduleRows(scheduleRows)

  const profIdsWithSchedule = getProfessionalIdsWithSchedule({
    workingScheduleRows: scheduleRows,
    activeLocationIds,
    overrideLocationProfessionals: overrideContext.locationProfessionals,
  })

  const professionals = professionalRows
    .filter((p) => profIdsWithSchedule.has(p.id))
    .map((p) => ({ id: p.id, name: p.name }))

  const linkedServiceIds = new Set(links.map((l) => l.service_id))

  const mapServiceOption = (s: (typeof servicesWithLocations)[number]) => ({
    id: s.id,
    name: s.name,
    location_id: s.location_id,
    location_ids: s.location_ids ?? [],
    duration_min: s.duration_min,
    price_cents: s.price_cents,
  })

  const services = servicesWithLocations
    .filter((s) => linkedServiceIds.has(s.id) && !(s as { is_campaign_only?: boolean }).is_campaign_only)
    .map(mapServiceOption)

  const campaignServices = servicesWithLocations
    .filter((s) => (s as { is_campaign_only?: boolean }).is_campaign_only === true)
    .map(mapServiceOption)

  const locationProfessionalClosedWeekdays = Object.fromEntries(locationProfClosedWeekdaysAll)

  const professionalOverrideOnlyAtLocation = buildProfessionalOverrideOnlyAtLocation({
    workingScheduleRows: scheduleRows,
    activeLocationIds,
    overrideDatesByLocation: overrideContext.overrideDatesByLocation,
  })

  // Slugs devem coincidir com a página pública (/[slug]/schedule): serviços ativos e
  // visíveis no link. Serviços só internos ficam de fora. Nomes duplicados (consulta
  // normal vs campanha) precisam do mesmo conjunto, senão o slug do link não bate.
  const slugRegistry = buildScheduleSlugRegistry({
    professionals,
    locations: activeLocations.map((l) => ({ id: l.id, name: l.name })),
    services: servicesWithLocations.map((s) => ({ id: s.id, name: s.name })),
  })

  return {
    locations: bookableLocations.map((l) => ({
      id: l.id,
      name: l.name,
      address_city: l.address_city,
      address_state: l.address_state,
    })),
    professionals,
    services,
    campaignServices,
    locationProfessionals,
    links,
    scheduleAvailability: {
      professionalClosedWeekdays,
      locationProfessionalClosedWeekdays,
      professionalWorkingWeekdays,
      locationProfessionalWorkingWeekdays,
      professionalOverrideDates: overrideContext.overrideDatesByProfessional,
      professionalOverrideDatesByLocation: overrideContext.overrideDatesByLocation,
      professionalOverrideOnlyAtLocation,
      professionalRotationContext,
    },
    slugRegistry,
    redirectOnlyLocations: redirectOnlyLocations.map((l) => ({
      id: l.id,
      name: l.name,
      address_city: l.address_city,
      address_state: l.address_state,
    })),
  }
}
