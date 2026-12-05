import { createClient } from '@/lib/db-client/server'
import { buildLandingCssVars, derivePalette } from '@/lib/landing-palettes'
import {
  normalizePracticeAreas,
  professionalOneLineLabel,
} from '@/lib/professional-display'
import { PROFESSIONAL_TYPE_SECRETARIADO } from '@/lib/professional-type'
import {
  LANDING_SECTION_KEYS,
  normalizeSectionOrder,
  withSectionEnabledDefaults,
  normalizeLandingHeaderCtaAnimation,
  withUiTextDefaults,
  type LandingGalleryItem,
  type LandingLogoLayout,
  type LandingSectionKey,
  type LandingSettings,
  type LandingVideoItem,
  type LandingVideoSlot,
} from '@/lib/landing-types'
import type { PublicBusinessLocation, PublicService } from '../agenda/lib'
import { enrichServicesWithLocationNames } from '../agenda/lib'
import { onlyPublicBookableServices } from '@/lib/booking/public-bookable-service'
import { getBusinessServiceIdsLinkedToProfessionals } from '@/lib/booking/services-linked-to-professionals'
import { attachServiceLocationIds } from '@/lib/actions/services'
import { withLandingTextDefaults } from '@/lib/landing-texts'
import { resolveHeroCtaButtons } from '@/lib/landing-hero-ctas'
import { landingDisplayImageUrl, landingDisplayVideoUrl } from '@/lib/safeMediaUrl'
import {
  resolveLandingHeaderBrandDisplay,
  resolveLandingHeroBrandDisplay,
} from '@/lib/landing-logo-display'
import {
  normalizeLandingVideoFramePreset,
  type LandingVideoFramePreset,
} from '@/lib/videoFramePreset'
import type { CSSProperties } from 'react'
import { MessageCircle } from 'lucide-react'
import { buildWhatsAppMeUrl } from '@/lib/phone/normalize-brazil-phone'
import { getVisibleLandingPublicNavItems } from './landingPublicNav'
import { LandingBottomQuickNav } from './LandingBottomQuickNav'
import { LandingHeader } from './LandingHeader'
import { LandingHero } from './LandingHero'
import { LandingAbout } from './LandingAbout'
import { LandingUnits } from './LandingUnits'
import { LandingGallery } from './LandingGallery'
import { LandingProfessionals } from './LandingProfessionals'
import {
  LandingVideoCarousel,
  LandingVideoSingle,
} from './LandingVideo'
import { LandingServices } from './LandingServices'
import { LandingFooter } from './LandingFooter'
import './landing.css'

type Business = {
  id: string
  name: string
  phone: string | null
  whatsapp: string | null
  email: string | null
  slug: string
  description: string | null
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

function asSettings(row: Record<string, unknown> | null): LandingSettings | null {
  if (!row) return null
  const landing_logo_layout: LandingLogoLayout =
    row.landing_logo_layout === 'horizontal' ? 'horizontal' : 'square'
  const landing_logo_url =
    typeof row.landing_logo_url === 'string' && row.landing_logo_url.trim() !== ''
      ? row.landing_logo_url.trim()
      : null

  const headerUrl =
    'landing_header_logo_url' in row
      ? typeof row.landing_header_logo_url === 'string' && row.landing_header_logo_url.trim() !== ''
        ? row.landing_header_logo_url.trim()
        : null
      : landing_logo_url
  const heroUrl =
    'landing_hero_logo_url' in row
      ? typeof row.landing_hero_logo_url === 'string' && row.landing_hero_logo_url.trim() !== ''
        ? row.landing_hero_logo_url.trim()
        : null
      : landing_logo_url

  return {
    ...row,
    landing_logo_url,
    landing_logo_layout,
    landing_header_logo_url: headerUrl,
    landing_header_logo_layout:
      row.landing_header_logo_layout === 'horizontal' ? 'horizontal' : landing_logo_layout,
    landing_header_logo_enabled:
      'landing_header_logo_enabled' in row ? row.landing_header_logo_enabled !== false : headerUrl !== null,
    landing_hero_logo_url: heroUrl,
    landing_hero_logo_layout:
      row.landing_hero_logo_layout === 'horizontal' ? 'horizontal' : landing_logo_layout,
    landing_hero_logo_enabled:
      'landing_hero_logo_enabled' in row ? row.landing_hero_logo_enabled !== false : heroUrl !== null,
    section_order: normalizeSectionOrder(row.section_order as string[] | null),
    section_enabled: withSectionEnabledDefaults(
      (row.section_enabled as Partial<Record<string, boolean>> | null) ?? null,
    ),
    ui_texts: (row.ui_texts as LandingSettings['ui_texts'] | null) ?? {},
  } as LandingSettings
}

export async function LandingTemplate({ slug, business }: Props) {
  const supabase = await createClient()

  const [
    { data: rawSettings },
    { data: rawLocations },
    { data: rawServices },
    { data: rawGallery },
    { data: rawVideos },
    { data: rawProfessionals },
  ] = await Promise.all([
    supabase
      .from('business_landing_settings')
      .select('*')
      .eq('business_id', business.id)
      .maybeSingle(),
    supabase
      .from('business_locations')
      .select(
        'id, name, is_main, address_street, address_number, address_complement, address_district, address_zip, address_city, address_state, latitude, longitude, instagram, facebook, website, whatsapp, cover_url, google_maps_url, public_booking_redirect_enabled, public_booking_redirect_url',
      )
      .eq('business_id', business.id)
      .eq('is_active', true)
      .order('is_main', { ascending: false })
      .order('created_at', { ascending: true }),
    onlyPublicBookableServices(
      supabase
        .from('business_services')
        .select('id, name, duration_min, price_cents, image_url, location_id, is_campaign_only')
        .eq('business_id', business.id),
    )
      .order('sort_order', { ascending: true })
      .order('name', { ascending: true }),
    supabase
      .from('business_landing_gallery')
      .select('*')
      .eq('business_id', business.id)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true }),
    supabase
      .from('business_landing_videos')
      .select('*')
      .eq('business_id', business.id),
    supabase
      .from('business_professionals')
      .select(
        'id, name, profession, practice_areas, specialty, avatar_url, public_description, instagram, facebook, linkedin, professional_type',
      )
      .eq('business_id', business.id)
      .eq('is_active', true)
      .eq('show_on_public_page', true)
      .neq('professional_type', PROFESSIONAL_TYPE_SECRETARIADO)
      .order('sort_order', { ascending: true })
      .order('name', { ascending: true }),
  ])

  const linkedServiceIds = await getBusinessServiceIdsLinkedToProfessionals(supabase, business.id)

  const baseSettings = asSettings(rawSettings as Record<string, unknown> | null)
  const locations = (rawLocations ?? []) as PublicBusinessLocation[]
  const settings = baseSettings
    ? withLandingTextDefaults(baseSettings, { hasUnits: locations.length > 0 })
    : null
  const palette = derivePalette(
    settings?.palette_preset ?? 'teal',
    settings?.palette_primary_hex ?? null,
  )
  const cssVars = buildLandingCssVars(
    palette,
    settings
      ? {
          lp_button_primary_hex: settings.lp_button_primary_hex ?? null,
          lp_header_bg_hex: settings.lp_header_bg_hex ?? null,
          lp_header_text_hex: settings.lp_header_text_hex ?? null,
          lp_header_cta_bg_hex: settings.lp_header_cta_bg_hex ?? null,
          lp_header_cta_text_hex: settings.lp_header_cta_text_hex ?? null,
        }
      : null,
  )

  /** Vars do header/CTA para o menu mobile (portal em `body` não herda `.lp-root`). */
  const cssVarsByKey = cssVars as Record<string, string | undefined>
  const landingPortalHeaderVars = {
    ['--lp-header-bg']: String(cssVarsByKey['--lp-header-bg'] ?? palette.surface),
    ['--lp-header-text']: String(cssVarsByKey['--lp-header-text'] ?? palette.onSurface),
    ['--lp-header-cta-bg']: String(cssVarsByKey['--lp-header-cta-bg'] ?? palette.primary),
    ['--lp-header-cta-bg-hover']: String(cssVarsByKey['--lp-header-cta-bg-hover'] ?? palette.primary),
    ['--lp-header-cta-text']: String(cssVarsByKey['--lp-header-cta-text'] ?? '#ffffff'),
  } as CSSProperties

  const sectionOrder = settings?.section_order ?? LANDING_SECTION_KEYS
  const sectionEnabled = settings?.section_enabled ?? withSectionEnabledDefaults(null)
  const ui = withUiTextDefaults(settings?.ui_texts ?? {})

  const servicesRaw = await attachServiceLocationIds(
    supabase,
    ((rawServices ?? []) as PublicService[]).filter(
      (s) => linkedServiceIds.has(s.id) && !s.is_campaign_only,
    ),
  )
  const services = enrichServicesWithLocationNames(servicesRaw, locations)
  const galleryItemsRaw = (rawGallery ?? []) as LandingGalleryItem[]
  const galleryItems = galleryItemsRaw
    .map((item) => {
      const u = landingDisplayImageUrl(item.image_url)
      if (!u) return null
      return { ...item, image_url: u }
    })
    .filter((item): item is LandingGalleryItem => item != null)

  const videoItems = ((rawVideos ?? []) as LandingVideoItem[]).map((row) => ({
    ...row,
    frame_preset: normalizeLandingVideoFramePreset(
      (row as LandingVideoItem & { frame_preset?: string }).frame_preset,
    ),
  }))

  const videoBySlot = new Map(videoItems.map((v) => [v.slot, v]))

  function presetFor(slot: LandingVideoSlot): LandingVideoFramePreset {
    return videoBySlot.get(slot)?.frame_preset ?? '16:9'
  }

  function posterForRow(row: LandingVideoItem | undefined): string | null {
    const raw = row?.poster_url?.trim()
    if (!raw) return null
    return landingDisplayImageUrl(raw)
  }

  const carouselSlots = ['carousel_1', 'carousel_2', 'carousel_3'] as const
  const carouselEntries = carouselSlots
    .map((slot) => {
      const row = videoBySlot.get(slot)
      if (!row?.video_url?.trim()) return null
      const url = landingDisplayVideoUrl(row.video_url.trim())
      if (!url) return null
      return {
        url,
        framePreset: presetFor(slot),
        posterUrl: posterForRow(row),
      }
    })
    .filter(
      (
        e,
      ): e is {
        url: string
        framePreset: LandingVideoFramePreset
        posterUrl: string | null
      } => e != null,
    )

  const single1Row = videoBySlot.get('single_1')
  const single2Row = videoBySlot.get('single_2')
  const single1Url =
    single1Row?.video_url?.trim()
      ? landingDisplayVideoUrl(single1Row.video_url.trim())
      : null
  const single2Url =
    single2Row?.video_url?.trim()
      ? landingDisplayVideoUrl(single2Row.video_url.trim())
      : null
  const single1Preset = presetFor('single_1')
  const single2Preset = presetFor('single_2')

  const avatarRawUrl = business.avatar_url?.trim() || null
  const headerBrandDisplay = resolveLandingHeaderBrandDisplay({
    headerEnabled: settings?.landing_header_logo_enabled ?? true,
    headerLogoUrl: settings?.landing_header_logo_url,
    headerLogoLayout: settings?.landing_header_logo_layout ?? 'square',
    heroEnabled: settings?.landing_hero_logo_enabled ?? true,
    heroLogoUrl: settings?.landing_hero_logo_url,
    avatarUrl: avatarRawUrl,
  })
  const heroBrandDisplay = resolveLandingHeroBrandDisplay({
    heroEnabled: settings?.landing_hero_logo_enabled ?? true,
    heroLogoUrl: settings?.landing_hero_logo_url,
    heroLogoLayout: settings?.landing_hero_logo_layout ?? 'square',
    headerEnabled: settings?.landing_header_logo_enabled ?? true,
    headerLogoUrl: settings?.landing_header_logo_url,
    avatarUrl: avatarRawUrl,
  })
  const headerBrandDisplayResolved = {
    ...headerBrandDisplay,
    url: headerBrandDisplay.url ? landingDisplayImageUrl(headerBrandDisplay.url) : null,
  }
  const heroBrandDisplayResolved = {
    ...heroBrandDisplay,
    url: heroBrandDisplay.url ? landingDisplayImageUrl(heroBrandDisplay.url) : null,
  }
  const bannerDisplayUrl = business.banner_url
    ? landingDisplayImageUrl(business.banner_url)
    : null

  const hasGallery = galleryItems.length > 0
  const professionals = ((rawProfessionals ?? []) as Array<{
    id: string
    name: string
    profession?: string | null
    practice_areas?: unknown
    specialty?: string | null
    avatar_url: string | null
    public_description?: string | null
    instagram?: string | null
    facebook?: string | null
    linkedin?: string | null
  }>).map((professional) => {
    const practiceAreas = normalizePracticeAreas(professional.practice_areas)
    const profession = professional.profession ?? null

    return {
      id: professional.id,
      name: professional.name,
      specialty: professionalOneLineLabel(
        profession,
        practiceAreas,
        professional.specialty ?? null,
      ),
      avatar_url: professional.avatar_url,
      public_description:
        typeof professional.public_description === 'string' &&
        professional.public_description.trim()
          ? professional.public_description.trim()
          : null,
      instagram:
        typeof professional.instagram === 'string' && professional.instagram.trim()
          ? professional.instagram.trim()
          : null,
      facebook:
        typeof professional.facebook === 'string' && professional.facebook.trim()
          ? professional.facebook.trim()
          : null,
      linkedin:
        typeof professional.linkedin === 'string' && professional.linkedin.trim()
          ? professional.linkedin.trim()
          : null,
    }
  })
  const hasProfessionals = professionals.length > 0
  const hasServices = services.length > 0
  const heroCtaButtons = resolveHeroCtaButtons({
    slug,
    sectionEnabled,
    hasUnits: locations.length > 0,
    hasServices,
    ui,
    primaryLabel: settings?.hero_cta_label ?? null,
    secondaryLabel: settings?.hero_secondary_cta ?? null,
  })
  const hasVideo =
    (sectionEnabled.video_carrossel && carouselEntries.length > 0) ||
    (sectionEnabled.video_1 && !!single1Url) ||
    (sectionEnabled.video_2 && !!single2Url)

  const whatsappUrl = buildWhatsAppMeUrl(business.whatsapp, ui.whatsapp_message)
  const instagramUrl = business.instagram
    ? `https://instagram.com/${business.instagram}`
    : null
  const facebookUrl = business.facebook
    ? business.facebook.startsWith('http')
      ? business.facebook
      : `https://facebook.com/${business.facebook}`
    : null

  function renderSection(key: LandingSectionKey) {
    if (!sectionEnabled[key]) return null

    switch (key) {
      case 'sobre':
        return (
          <LandingAbout
            key={key}
            about={{
              kicker: settings?.about_kicker ?? null,
              title: settings?.about_title ?? null,
              text: settings?.about_text ?? null,
              text2: settings?.about_text2 ?? null,
              image_url: settings?.about_image_url ?? null,
            }}
            fallbackDescription={business.description}
            fallbackImageUrl={business.banner_url}
          />
        )
      case 'unidades':
        return (
          <LandingUnits
            key={key}
            units={{
              kicker: settings?.units_kicker ?? null,
              title: settings?.units_title ?? null,
              subtitle: settings?.units_subtitle ?? null,
              hours_text: settings?.units_hours_text ?? null,
              actions_heading: settings?.units_actions_heading ?? null,
            }}
            uiTexts={ui}
            locations={locations}
          />
        )
      case 'galeria':
        if (!hasGallery) return null
        return (
          <LandingGallery
            key={key}
            gallery={{
              kicker: settings?.gallery_kicker ?? null,
              title: settings?.gallery_title ?? null,
              subtitle: settings?.gallery_subtitle ?? null,
            }}
            items={galleryItems}
          />
        )
      case 'video_carrossel':
        if (carouselEntries.length === 0) return null
        return (
          <LandingVideoCarousel
            key={key}
            texts={{
              kicker: settings?.video_kicker ?? null,
              title: settings?.video_title ?? null,
              text: settings?.video_text ?? null,
            }}
            entries={carouselEntries}
            detailText={ui.video_detail_text}
          />
        )
      case 'video_1':
        if (!single1Url) return null
        return (
          <LandingVideoSingle
            key={key}
            id="video_1"
            texts={{
              kicker: settings?.video_kicker ?? null,
              title: settings?.video_title ?? null,
              text: settings?.video_text ?? null,
            }}
            videoUrl={single1Url}
            framePreset={single1Preset}
            posterUrl={posterForRow(videoBySlot.get('single_1'))}
            detailText={ui.video_detail_text}
          />
        )
      case 'video_2':
        if (!single2Url) return null
        return (
          <LandingVideoSingle
            key={key}
            id="video_2"
            texts={{
              kicker: settings?.video_kicker ?? null,
              title: settings?.video_title ?? null,
              text: settings?.video_text ?? null,
            }}
            videoUrl={single2Url}
            framePreset={single2Preset}
            posterUrl={posterForRow(videoBySlot.get('single_2'))}
            detailText={ui.video_detail_text}
          />
        )
      case 'colecoes':
        return (
          <LandingServices
            key={key}
            slug={slug}
            services={services}
            texts={{
              kicker: settings?.services_kicker ?? null,
              title: settings?.services_title ?? null,
              subtitle: settings?.services_subtitle ?? null,
            }}
            uiTexts={ui}
          />
        )
      case 'profissionais':
        if (!hasProfessionals) return null
        return (
          <LandingProfessionals
            key={key}
            slug={slug}
            professionals={professionals}
            texts={{
              kicker: settings?.professionals_kicker ?? null,
              title: settings?.professionals_title ?? null,
              subtitle: settings?.professionals_subtitle ?? null,
            }}
            uiTexts={ui}
          />
        )
    }
  }

  const publicNavSectionItems = getVisibleLandingPublicNavItems(
    sectionEnabled,
    {
      sobre: ui.menu_sobre,
      unidades: ui.menu_unidades,
      galeria: ui.menu_galeria,
      video: ui.menu_video,
      colecoes: ui.menu_colecoes,
      profissionais: ui.menu_profissionais,
    },
    hasGallery,
    hasVideo,
    hasProfessionals,
  )

  return (
    <div className="lp-root" style={cssVars}>
      <LandingHeader
        slug={slug}
        businessName={business.name}
        brandDisplay={headerBrandDisplayResolved}
        hasGallery={hasGallery}
        hasVideo={hasVideo}
        hasProfessionals={hasProfessionals}
        sectionEnabled={sectionEnabled}
        menuTexts={{
          sobre: ui.menu_sobre,
          unidades: ui.menu_unidades,
          galeria: ui.menu_galeria,
          video: ui.menu_video,
          colecoes: ui.menu_colecoes,
          profissionais: ui.menu_profissionais,
        }}
        headerCtaLabel={ui.header_cta_label}
        mobileMenuTitle={ui.mobile_menu_title}
        headerCtaAnimation={normalizeLandingHeaderCtaAnimation(
          settings?.lp_header_cta_animation,
        )}
        landingPortalHeaderVars={landingPortalHeaderVars}
      />

      <main>
        <LandingHero
          businessName={business.name}
          tagline={business.specialty || business.description || ''}
          brandDisplay={heroBrandDisplayResolved}
          bannerUrl={bannerDisplayUrl}
          hero={{
            kicker: settings?.hero_kicker ?? null,
            tagline: settings?.hero_tagline ?? null,
            scroll_label: settings?.hero_scroll_label ?? null,
          }}
          ctaButtons={heroCtaButtons}
        />
        {sectionOrder.map(renderSection)}
      </main>

      <LandingFooter
        businessName={business.name}
        whatsappUrl={whatsappUrl}
        instagramUrl={instagramUrl}
        facebookUrl={facebookUrl}
        uiTexts={ui}
      />

      <div className="h-[calc(4.5rem+env(safe-area-inset-bottom,0px))] shrink-0 md:hidden" aria-hidden />

      {whatsappUrl && (
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="lp-wa-float"
          aria-label="Conversar no WhatsApp"
        >
          <MessageCircle className="w-4 h-4" />
          <span className="hidden sm:inline">{ui.whatsapp_float_text}</span>
        </a>
      )}

      <LandingBottomQuickNav slug={slug} sectionItems={publicNavSectionItems} uiTexts={ui} />
    </div>
  )
}
