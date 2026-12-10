import { notFound } from 'next/navigation'
import type { Metadata } from 'next'
import { createClient } from '@/lib/db-client/server'
import { createAdminClient } from '@/lib/db-client/admin'
import {
  getPublicProfessionalServiceLinks,
  getPublicProfessionalClosedWeekdays,
  getPublicProfessionalClosedWeekdaysForLocations,
  getPublicProfessionalRotationContext,
} from '@/lib/actions/professionals'
import { getPublicOverrideSchedulingContext } from '@/lib/actions/schedule-overrides'
import { getUserPersonProfiles } from '@/lib/actions/user-person-profiles'
import { BookingForm } from '../BookingForm'
import { normalizePracticeAreas, professionalOneLineLabel } from '@/lib/professional-display'
import type { ProfileInitialData } from '../InlineProfileModal'
import { attachServiceLocationIds } from '@/lib/actions/services'
import { onlyPublicBookableServices } from '@/lib/booking/public-bookable-service'
import {
  fetchActiveBookingLocksForLoggedInUser,
  type ActiveBookingLock,
} from '@/lib/booking/duplicate-active-booking'
import { parsePublicScheduleSearchParams } from '@/lib/booking/public-schedule-url'
import { isPublicBusinessRowAvailable } from '@/lib/business/public-business-access'
import { BusinessPublicUnavailablePage } from '@/components/business/BusinessPublicUnavailablePage'
import { buildScheduleSlugRegistry, resolvePublicSchedulePrefillTokens } from '@/lib/booking/public-schedule-slug'
import { validatePublicSchedulePrefill } from '@/lib/booking/validate-schedule-prefill'
import {
  buildPublicScheduleShareContext,
  buildPublicSchedulePageMetadata,
} from '@/lib/booking/public-schedule-share'
import { loadPublicScheduleSharePreview } from '@/lib/booking/load-public-schedule-share-preview'
import { canShowPublicBookingForm } from '@/lib/booking/public-booking-redirect'
import { PublicScheduleShareHero } from '@/components/booking/PublicScheduleShareHero'
import Link from 'next/link'
import { ChevronLeft, Sparkles, AlertTriangle, ArrowRight } from 'lucide-react'
import { KlieenCompanyFooter } from '@/components/legal/KlieenCompanyFooter'
import { getAvailableSlots } from '@/lib/actions/booking-request'
import { buildWhatsAppMeUrl } from '@/lib/phone/normalize-brazil-phone'
import { getLocationAddressParts } from '../agenda/lib'

/** Endereço legível no cabeçalho do link, sem CEP. */
function formatCampaignAddressLine(location: {
  address_street?: string | null
  address_number?: string | null
  address_complement?: string | null
  address_district?: string | null
  address_zip?: string | null
  address_city?: string | null
  address_state?: string | null
}): string | null {
  const parts = getLocationAddressParts({
    address_street: location.address_street ?? null,
    address_number: location.address_number ?? null,
    address_complement: location.address_complement ?? null,
    address_district: location.address_district ?? null,
    address_zip: location.address_zip ?? null,
    address_city: location.address_city ?? null,
    address_state: location.address_state ?? null,
  }).filter((part) => !part.startsWith('CEP '))
  return parts.length > 0 ? parts.join(' · ') : null
}

type Props = {
  params: Promise<{ slug: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

const EMPTY_WEEKDAYS: number[] = []
const EMPTY_CLOSED_DATES: {
  date: string
  reason: string | null
  professional_id?: string | null
}[] = []

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const { slug } = await params
  const rawSearchParams = await searchParams
  const preview = await loadPublicScheduleSharePreview(slug, rawSearchParams)

  if (!preview) return { title: 'Clínica não encontrada' }

  return buildPublicSchedulePageMetadata(slug, preview, rawSearchParams)
}

export default async function SchedulePage({ params, searchParams }: Props) {
  const { slug } = await params
  const rawSearchParams = await searchParams
  const supabase = await createClient()

  // Fetch business and auth user in parallel — getUser() doesn't need business data
  const [{ data: business }, { data: authData }] = await Promise.all([
    supabase
      .from('businesses')
      .select(
        'id, name, whatsapp, avatar_url, avatar_layout, slug, block_multiple_active_bookings, account_status',
      )
      .eq('slug', slug)
      .maybeSingle(),
    supabase.auth.getUser(),
  ])

  if (!business) notFound()

  const businessName = business.name
  if (!isPublicBusinessRowAvailable(business)) {
    return <BusinessPublicUnavailablePage businessName={businessName} />
  }

  const { user } = authData
  const blockMultipleActiveBookings = business.block_multiple_active_bookings ?? true

  // All main data + conditional user profile in parallel
  const [{ data: rawServices }, { data: rawProfessionals }, { data: locations }, profileResult, personProfiles] = await Promise.all([
    onlyPublicBookableServices(
      supabase
        .from('business_services')
        .select('id, name, duration_min, price_cents, image_url, location_id, is_campaign_only')
        .eq('business_id', business.id),
    )
      .order('sort_order', { ascending: true })
      .order('name', { ascending: true }),
    supabase
      .from('business_professionals')
      .select('id, name, profession, professional_registry, practice_areas, specialty, avatar_url, public_description')
      .eq('business_id', business.id)
      .eq('is_active', true)
      .eq('show_on_public_page', true)
      .order('sort_order', { ascending: true })
      .order('name', { ascending: true }),
    supabase
      .from('business_locations')
      .select(
        'id, name, is_main, address_street, address_number, address_complement, address_district, address_zip, address_city, address_state, public_booking_redirect_enabled, public_booking_redirect_url',
      )
      .eq('business_id', business.id)
      .eq('is_active', true)
      .order('is_main', { ascending: false })
      .order('created_at', { ascending: true }),
    user
      ? supabase
          .from('user_profiles')
          .select('full_name, phone, birth_date, address_cep, address_logradouro, address_numero, address_complemento, address_bairro, address_cidade, address_estado')
          .eq('user_id', user.id)
          .single()
      : Promise.resolve({ data: null }),
    user ? getUserPersonProfiles() : Promise.resolve([]),
  ])

  const services = await attachServiceLocationIds(supabase, rawServices ?? [])

  // Build profile prefill data from already-fetched profile
  let prefillProfile: { name: string; phone: string } | undefined
  let initialProfileData: ProfileInitialData | undefined
  if (user) {
    const profile = profileResult.data
    initialProfileData = {
      full_name:           profile?.full_name           ?? '',
      email:               user.email                   ?? '',
      phone:               profile?.phone               ?? '',
      birth_date:          profile?.birth_date           ?? '',
      address_cep:         profile?.address_cep          ?? '',
      address_logradouro:  profile?.address_logradouro   ?? '',
      address_numero:      profile?.address_numero       ?? '',
      address_complemento: profile?.address_complemento ?? '',
      address_bairro:      profile?.address_bairro       ?? '',
      address_cidade:      profile?.address_cidade       ?? '',
      address_estado:      profile?.address_estado       ?? '',
    }
    if (profile?.full_name && profile?.phone) {
      prefillProfile = { name: profile.full_name, phone: profile.phone }
    }
  }

  // Pre-check for duplicate active bookings — per person + professional (logged-in only)
  let activeBookingLocks: ActiveBookingLock[] = []
  if (blockMultipleActiveBookings && user && prefillProfile?.name) {
    const adminClient = createAdminClient()
    activeBookingLocks = await fetchActiveBookingLocksForLoggedInUser(adminClient, {
      businessId: business.id,
      selfName: prefillProfile.name,
      personProfiles: personProfiles.map(p => ({ id: p.id, full_name: p.full_name })),
    })
  }

  // All professional and location data fetched in a single parallel round trip
  const allProfIds = (rawProfessionals ?? []).map(p => p.id)
  const locationList = locations ?? []

  const [
    workingScheduleRowsResult,
    professionalServiceLinks,
    professionalClosedWeekdays,
    locationProfClosedWeekdaysAll,
    overrideSchedulingContext,
    professionalRotationContext,
  ] = await Promise.all([
    supabase
      .from('professional_schedules')
      .select('professional_id, location_id')
      .in('professional_id', allProfIds.length > 0 ? allProfIds : ['']),
    getPublicProfessionalServiceLinks(allProfIds),
    getPublicProfessionalClosedWeekdays(allProfIds),
    locationList.length > 0
      ? getPublicProfessionalClosedWeekdaysForLocations(
          allProfIds,
          locationList.map((l) => l.id),
        ).then((map) =>
          Object.entries(map).map(([locationId, profMap]) => [locationId, profMap] as const),
        )
      : Promise.resolve([] as readonly (readonly [string, Record<string, number[]>])[]),
    getPublicOverrideSchedulingContext(allProfIds),
    getPublicProfessionalRotationContext(allProfIds),
  ])

  const workingScheduleRows = workingScheduleRowsResult.data
  const locationProfessionalClosedWeekdays = Object.fromEntries(locationProfClosedWeekdaysAll) as Record<string, Record<string, number[]>>

  const activeLocationIds = new Set(locationList.map(l => l.id))

  // Location-specific rows for active locations (used to build the location→professionals map).
  const locationSpecificRows =
    activeLocationIds.size > 0
      ? (workingScheduleRows ?? []).filter(
          r => r.location_id != null && activeLocationIds.has(r.location_id)
        )
      : (workingScheduleRows ?? [])

  // A professional qualifies if they have schedule rows for any active location OR global rows
  // (location_id = null). Global rows are the fallback used by slot-generation via
  // pickProfessionalScheduleRowsForScope — removing location-specific schedules must not
  // hide professionals that still have a global schedule configured.
  const profIdsWithRecurringSchedule = new Set(
    (workingScheduleRows ?? [])
      .filter(r => r.location_id == null || (r.location_id != null && activeLocationIds.has(r.location_id)))
      .map(r => r.professional_id)
  )
  const profIdsWithOverrideOnly = new Set(
    Object.values(overrideSchedulingContext.locationProfessionals).flat(),
  )
  const profIdsWithSchedule = new Set([...profIdsWithRecurringSchedule, ...profIdsWithOverrideOnly])

  const professionals = (rawProfessionals ?? [])
    .filter((p) => profIdsWithSchedule.has(p.id))
    .map((p) => {
      const areas = normalizePracticeAreas((p as { practice_areas?: unknown }).practice_areas)
      const prof = (p as { profession?: string | null }).profession ?? null
      const registry =
        typeof (p as { professional_registry?: string | null }).professional_registry === 'string'
          ? (p as { professional_registry: string }).professional_registry.trim()
          : ''
      const pubDesc = (p as { public_description?: string | null }).public_description
      return {
        id: p.id,
        name: p.name,
        profession: prof,
        practice_areas: areas,
        specialty: professionalOneLineLabel(
          prof,
          areas,
          (p as { specialty?: string | null }).specialty ?? null,
          registry || null,
        ),
        avatar_url: p.avatar_url,
        public_description:
          typeof pubDesc === 'string' && pubDesc.trim() ? pubDesc.trim() : null,
      }
    })

  // Map locationId → professionalIds.
  // Professionals with location-specific rows appear only in their locations.
  // Professionals with only global (location_id = null) schedules are available at every
  // active location — slot generation will use the global schedule as a fallback.
  const profsWithLocationSchedule = new Set(locationSpecificRows.map(r => r.professional_id))
  const globalOnlyProfIds = [...profIdsWithRecurringSchedule].filter(
    id => !profsWithLocationSchedule.has(id),
  )

  const locationProfessionals: Record<string, string[]> = {}
  for (const row of locationSpecificRows) {
    if (row.location_id) {
      if (!locationProfessionals[row.location_id]) locationProfessionals[row.location_id] = []
      if (!locationProfessionals[row.location_id].includes(row.professional_id)) {
        locationProfessionals[row.location_id].push(row.professional_id)
      }
    }
  }
  // Add global-only professionals to every active location
  for (const locId of activeLocationIds) {
    for (const profId of globalOnlyProfIds) {
      if (!locationProfessionals[locId]) locationProfessionals[locId] = []
      if (!locationProfessionals[locId].includes(profId)) {
        locationProfessionals[locId].push(profId)
      }
    }
  }

  // Unidades com atendimento temporário (mesmo sem agenda recorrente na unidade)
  for (const [locId, profIds] of Object.entries(overrideSchedulingContext.locationProfessionals)) {
    if (!activeLocationIds.has(locId)) continue
    if (!locationProfessionals[locId]) locationProfessionals[locId] = []
    for (const profId of profIds) {
      if (!locationProfessionals[locId].includes(profId)) {
        locationProfessionals[locId].push(profId)
      }
    }
  }

  const profsWithRecurringAtLocation = new Map<string, Set<string>>()
  for (const row of locationSpecificRows) {
    if (!row.location_id) continue
    if (!profsWithRecurringAtLocation.has(row.location_id)) {
      profsWithRecurringAtLocation.set(row.location_id, new Set())
    }
    profsWithRecurringAtLocation.get(row.location_id)!.add(row.professional_id)
  }

  const professionalOverrideOnlyAtLocation: Record<string, string[]> = {}
  for (const [locId, profMap] of Object.entries(overrideSchedulingContext.overrideDatesByLocation)) {
    for (const profId of Object.keys(profMap)) {
      const hasRecurringAtLoc = profsWithRecurringAtLocation.get(locId)?.has(profId)
      if (!hasRecurringAtLoc) {
        if (!professionalOverrideOnlyAtLocation[locId]) professionalOverrideOnlyAtLocation[locId] = []
        professionalOverrideOnlyAtLocation[locId].push(profId)
      }
    }
  }

  const whatsappUrl = buildWhatsAppMeUrl(business.whatsapp)

  const scheduleSlugRegistry = buildScheduleSlugRegistry({
    professionals: professionals.map((p) => ({ id: p.id, name: p.name })),
    locations: locationList.map((l) => ({ id: l.id, name: l.name })),
    services: (services ?? []).map((s) => ({ id: s.id, name: s.name })),
  })

  const campaignServiceIds = new Set(
    (services ?? [])
      .filter((s) => (s as { is_campaign_only?: boolean }).is_campaign_only === true)
      .map((s) => s.id),
  )

  const schedulePrefill = validatePublicSchedulePrefill({
    raw: resolvePublicSchedulePrefillTokens(
      parsePublicScheduleSearchParams(rawSearchParams),
      scheduleSlugRegistry,
    ),
    professionalIds: new Set(professionals.map((p) => p.id)),
    locationIds: new Set(locationList.map((l) => l.id)),
    serviceIds: new Set((services ?? []).map((s) => s.id)),
    campaignServiceIds,
    locationProfessionals,
    links: professionalServiceLinks,
    services: services ?? [],
  })

  const isCampaignLinkMode = !!(
    schedulePrefill.professionalId ||
    schedulePrefill.locationId ||
    schedulePrefill.serviceId ||
    schedulePrefill.preferredDate
  )

  const shareContext = buildPublicScheduleShareContext({
    business: {
      name: business.name,
      avatar_url: business.avatar_url,
      avatar_layout: (business as { avatar_layout?: string | null }).avatar_layout,
    },
    schedulePrefill,
    professionals: professionals.map((p) => ({
      id: p.id,
      name: p.name,
      avatar_url: p.avatar_url,
      specialty: p.specialty,
    })),
    locations: locationList.map((l) => ({
      id: l.id,
      name: l.name,
      address_city: l.address_city,
      address_state: l.address_state,
      address_line: formatCampaignAddressLine(l),
    })),
    services: (services ?? []).map((s) => ({
      id: s.id,
      name: s.name,
      price_cents: s.price_cents,
      is_campaign_only: s.is_campaign_only === true,
    })),
  })

  const showCampaignShareHero =
    isCampaignLinkMode &&
    !!(shareContext.professional || shareContext.service || shareContext.location || shareContext.preferredDate)

  const bookingLocations = (locations ?? []).map((location) => ({
    id: location.id,
    name: location.name,
    is_main: location.is_main,
    address_street: location.address_street,
    address_number: location.address_number,
    address_complement: location.address_complement,
    address_district: location.address_district,
    address_zip: location.address_zip,
    address_city: location.address_city,
    address_state: location.address_state,
    public_booking_redirect_enabled: location.public_booking_redirect_enabled ?? false,
    public_booking_redirect_url: location.public_booking_redirect_url ?? null,
  }))

  const canShowBookingForm = canShowPublicBookingForm({
    bookableProfessionalCount: professionals.length,
    locations: bookingLocations,
    locationProfessionals,
  })

  let initialAvailableSlots: string[] | undefined
  const prefetchDate = schedulePrefill.preferredDate
  const prefetchService = prefetchDate
    ? (services ?? []).find((s) => s.id === schedulePrefill.serviceId)
    : undefined
  if (prefetchDate && prefetchService && prefetchService.duration_min > 0) {
    initialAvailableSlots = await getAvailableSlots(
      business.id,
      prefetchDate,
      prefetchService.duration_min,
      schedulePrefill.professionalId,
      schedulePrefill.locationId,
    )
  }

  return (
    <div className="h-full overflow-x-hidden overflow-y-auto bg-background">

      <PublicScheduleShareHero slug={slug} share={shareContext} />

      {/* ── FORM AREA ── */}
      <div className="mx-auto max-w-3xl px-3 py-5 sm:px-5 sm:py-8">

        {canShowBookingForm ? (
          <BookingForm
            businessId={business.id}
            businessName={business.name}
            businessAvatarUrl={business.avatar_url}
            whatsappUrl={whatsappUrl}
            services={services}
            professionals={professionals ?? []}
            locations={bookingLocations}
            closedWeekdays={EMPTY_WEEKDAYS}
            closedDates={EMPTY_CLOSED_DATES}
            professionalServiceLinks={professionalServiceLinks}
            professionalClosedWeekdays={professionalClosedWeekdays}
            locationProfessionalClosedWeekdays={locationProfessionalClosedWeekdays}
            locationProfessionals={locationProfessionals}
            professionalOverrideDates={overrideSchedulingContext.overrideDatesByProfessional}
            professionalOverrideDatesByLocation={overrideSchedulingContext.overrideDatesByLocation}
            professionalOverrideOnlyAtLocation={professionalOverrideOnlyAtLocation}
            professionalRotationContext={professionalRotationContext}
            blockMultipleActiveBookings={blockMultipleActiveBookings}
            activeBookingLocks={activeBookingLocks}
            prefillProfile={prefillProfile}
            initialProfileData={initialProfileData}
            isLoggedIn={!!user}
            personProfiles={personProfiles}
            initialProfessionalId={schedulePrefill.professionalId}
            initialLocationId={schedulePrefill.locationId}
            initialServiceId={schedulePrefill.serviceId}
            initialPreferredDate={schedulePrefill.preferredDate ?? undefined}
            lockPreferredDate={schedulePrefill.lockPreferredDate ?? false}
            showServicePrice={schedulePrefill.showServicePrice !== false}
            initialAvailableSlots={initialAvailableSlots}
            hidePrefillSummary={showCampaignShareHero}
          />
        ) : (
          <div className="bg-surface-container-lowest border border-outline-variant/30 rounded-3xl shadow-ambient p-10 text-center">
            <div className="w-16 h-16 rounded-3xl bg-amber-50 dark:bg-amber-900/20 flex items-center justify-center mx-auto mb-5">
              <AlertTriangle className="w-7 h-7 text-amber-500" />
            </div>
            <h2 className="text-base font-black text-on-surface mb-2 tracking-tight">
              Agendamento temporariamente indisponível
            </h2>
            <p className="text-sm text-on-surface-variant max-w-xs mx-auto mb-7 leading-relaxed">
              Nenhum profissional está com horários configurados no momento.
              Entre em contato diretamente com o estabelecimento.
            </p>
            <Link
              href={`/${slug}`}
              className="inline-flex items-center gap-2 gradient-primary text-on-primary font-bold text-sm px-6 py-3 rounded-xl shadow-ambient hover:brightness-110 transition-all"
            >
              <ChevronLeft className="w-4 h-4" />
              Ver página do estabelecimento
            </Link>
          </div>
        )}
      </div>

      {/* ── FOOTER ── */}
      <footer className="mt-8 sm:mt-10 border-t border-outline-variant/40">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 py-5 sm:py-6 flex flex-col sm:flex-row items-center justify-between gap-3">
          <a
            href="/"
            className="inline-flex items-center gap-2 text-on-surface-variant hover:text-primary text-xs font-semibold transition-colors group"
          >
            <div className="w-6 h-6 rounded-lg bg-primary/10 flex items-center justify-center group-hover:bg-primary/20 transition-colors">
              <Sparkles className="w-3 h-3 text-primary" />
            </div>
            Agendamento online por <span className="font-black text-on-surface">KLIEEN</span>
          </a>
          {!isCampaignLinkMode ? (
            <Link
              href={`/${slug}`}
              className="inline-flex items-center gap-1.5 text-on-surface-variant hover:text-primary text-xs font-semibold transition-colors"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              Voltar ao estabelecimento
            </Link>
          ) : null}
        </div>
        <div className="border-t border-outline-variant/25 py-4">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-1.5">
            <Link href="/termos-de-uso" className="text-[11px] text-outline hover:text-primary transition-colors font-medium">Termos de Uso</Link>
            <span className="text-outline-variant text-[11px]">·</span>
            <Link href="/politica-de-privacidade" className="text-[11px] text-outline hover:text-primary transition-colors font-medium">Política de Privacidade</Link>
            <span className="text-outline-variant text-[11px]">·</span>
            <Link href="/politica-de-cookies" className="text-[11px] text-outline hover:text-primary transition-colors font-medium">Política de Cookies</Link>
          </div>
          <KlieenCompanyFooter
            className="mx-auto mt-3 max-w-3xl px-4 text-center sm:px-6"
            showCopyright={false}
            variant="compact"
            developerClassName="text-[10px] text-outline/80"
          />
        </div>
      </footer>
    </div>
  )
}
