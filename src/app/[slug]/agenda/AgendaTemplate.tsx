import { createClient } from '@/lib/db-client/server'
import { onlyPublicBookableServices } from '@/lib/booking/public-bookable-service'
import { getBusinessServiceIdsLinkedToProfessionals } from '@/lib/booking/services-linked-to-professionals'
import { attachServiceLocationIds } from '@/lib/actions/services'
import { normalizePracticeAreas, professionalOneLineLabel } from '@/lib/professional-display'
import { PROFESSIONAL_TYPE_SECRETARIADO } from '@/lib/professional-type'
import { hasConfiguredGoogleMapsEmbed } from '@/lib/google-maps/parse-url'
import { AgendaHero } from './AgendaHero'
import { AgendaServicesGrid } from './AgendaServicesGrid'
import { AgendaHours } from './AgendaHours'
import { AgendaProfessionals, type AgendaProfessional } from './AgendaProfessionals'
import { AgendaLocation } from './AgendaLocation'
import { AgendaFooter } from './AgendaFooter'
import {
  enrichServicesWithLocationNames,
  googleMapsUrlsForLocation,
  computeOpenStatus,
  formatZip,
  getLocationAddressParts,
  pickBestLocation,
  type LocationMapItem,
  type PublicBusinessLocation,
  type PublicService,
  type UserAddress,
  type WorkingDay,
} from './lib'
import { buildWhatsAppMeUrl, normalizeBrazilPhoneDigits } from '@/lib/phone/normalize-brazil-phone'

type Business = {
  id: string
  name: string
  phone: string | null
  whatsapp: string | null
  email: string | null
  street: string | null
  number: string | null
  complement: string | null
  neighborhood: string | null
  city: string | null
  state: string | null
  zip_code: string | null
  slug: string
  description: string | null
  profession: string | null
  practice_areas: unknown
  specialty: string | null
  banner_url: string | null
  avatar_url: string | null
  website: string | null
  instagram: string | null
  facebook: string | null
}

interface Props {
  slug: string
  business: Business
}

export async function AgendaTemplate({ slug, business }: Props) {
  const supabase = await createClient()
  const { data: authData } = await supabase.auth.getUser()
  const auth = authData

  const practiceAreasPublic = normalizePracticeAreas(business.practice_areas)
  const credentialsLine = professionalOneLineLabel(
    business.profession,
    practiceAreasPublic,
    business.specialty,
  )

  const [
    { data: locations },
    { data: workingDays },
    { data: rawServices },
    { data: rawProfessionals },
    profileResult,
  ] = await Promise.all([
    supabase
      .from('business_locations')
      .select(
        'id, name, is_main, address_street, address_number, address_complement, address_district, address_zip, address_city, address_state, latitude, longitude, instagram, facebook, website, whatsapp, cover_url, google_maps_url, public_booking_redirect_enabled, public_booking_redirect_url',
      )
      .eq('business_id', business.id)
      .eq('is_active', true)
      .order('is_main', { ascending: false })
      .order('created_at', { ascending: true }),
    supabase
      .from('business_working_days')
      .select('day_of_week, is_open, open_time, close_time')
      .eq('business_id', business.id)
      .is('location_id', null)
      .order('day_of_week'),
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
      .select('id, name, profession, practice_areas, specialty, avatar_url, public_description')
      .eq('business_id', business.id)
      .eq('is_active', true)
      .eq('show_on_public_page', true)
      .neq('professional_type', PROFESSIONAL_TYPE_SECRETARIADO)
      .order('sort_order', { ascending: true })
      .order('name', { ascending: true }),
    auth.user
      ? supabase
          .from('user_profiles')
          .select('address_cep, address_bairro, address_cidade, address_estado')
          .eq('user_id', auth.user.id)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ])

  const linkedServiceIds = await getBusinessServiceIdsLinkedToProfessionals(supabase, business.id)
  const allLocations = (locations ?? []) as PublicBusinessLocation[]
  const servicesRaw = await attachServiceLocationIds(
    supabase,
    ((rawServices ?? []) as PublicService[]).filter(
      (s) => linkedServiceIds.has(s.id) && !s.is_campaign_only,
    ),
  )
  const activeServices = enrichServicesWithLocationNames(servicesRaw, allLocations)
  const professionals = (rawProfessionals ?? []) as AgendaProfessional[]

  let userAddress: UserAddress | null = null
  if (auth.user && profileResult.data) {
    const profile = profileResult.data
    userAddress = {
      cep: profile.address_cep ?? null,
      bairro: profile.address_bairro ?? null,
      cidade: profile.address_cidade ?? null,
      estado: profile.address_estado ?? null,
    }
  }

  const selectedLocation = pickBestLocation(allLocations, userAddress)
  const locationAddressParts = selectedLocation ? getLocationAddressParts(selectedLocation) : []

  const whatsappUrl = buildWhatsAppMeUrl(business.whatsapp)

  const phoneDigits = business.phone ? normalizeBrazilPhoneDigits(business.phone) : ''
  const phoneUrl = phoneDigits ? `tel:+${phoneDigits}` : null

  const businessAddressParts = [
    business.street
      ? `${business.street}${business.number ? ', ' + business.number : ''}${business.complement ? ' ' + business.complement : ''}`
      : null,
    business.neighborhood,
    business.city && business.state ? `${business.city} - ${business.state}` : null,
    business.zip_code ? `CEP ${formatZip(business.zip_code)}` : null,
  ].filter(Boolean) as string[]

  const addressParts = locationAddressParts.length > 0 ? locationAddressParts : businessAddressParts

  const locationMapItems: LocationMapItem[] = allLocations
    .map((location) => {
      const mapAddressParts = getLocationAddressParts(location)
      const urls = googleMapsUrlsForLocation({
        latitude: location.latitude,
        longitude: location.longitude,
        location,
        placeLabel: location.name,
        google_maps_url: location.google_maps_url,
      })
      if (!urls) return null
      return {
        id: location.id,
        name: location.name,
        isMain: location.is_main,
        addressParts: mapAddressParts,
        mapsUrl: urls.mapsUrl,
        embedMapsUrl: urls.embedMapsUrl,
        satelliteBrowseUrl: urls.satelliteBrowseUrl,
        googleMapsUrl: location.google_maps_url ?? null,
        hasEmbed: hasConfiguredGoogleMapsEmbed(location.google_maps_url),
      }
    })
    .filter((item): item is LocationMapItem => item !== null)

  const hasAddress = addressParts.length > 0

  const instagramUrl = business.instagram ? `https://instagram.com/${business.instagram}` : null
  const facebookUrl = business.facebook
    ? business.facebook.startsWith('http')
      ? business.facebook
      : `https://facebook.com/${business.facebook}`
    : null

  const { todayDow, isOpenToday, isOpenNow, openStatusHint } = computeOpenStatus(
    (workingDays ?? null) as WorkingDay[] | null,
  )

  return (
    <div className="h-full overflow-y-auto bg-background">
      <AgendaHero
        slug={slug}
        business={business}
        credentialsLine={credentialsLine}
        whatsappUrl={whatsappUrl}
        phoneUrl={phoneUrl}
        instagramUrl={instagramUrl}
        facebookUrl={facebookUrl}
        isOpenToday={isOpenToday}
        isOpenNow={isOpenNow}
        openStatusHint={openStatusHint}
        hasAddress={hasAddress}
        addressParts={addressParts}
      />

      <main className="mx-auto mt-12 w-full max-w-5xl space-y-12 px-4 pb-4 sm:px-6 sm:space-y-16">
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 lg:items-start">
          <div className="lg:col-span-2">
            <AgendaServicesGrid slug={slug} activeServices={activeServices} />
          </div>
          <AgendaHours workingDays={(workingDays ?? null) as WorkingDay[] | null} todayDow={todayDow} />
        </div>

        <AgendaProfessionals slug={slug} professionals={professionals} />

        <AgendaLocation allLocations={allLocations} locationMapItems={locationMapItems} />
      </main>

      <AgendaFooter slug={slug} />
    </div>
  )
}
