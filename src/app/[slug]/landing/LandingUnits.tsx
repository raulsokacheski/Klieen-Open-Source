import Image from 'next/image'
import { MapPin, MessageCircle, Instagram, Facebook, Globe, Clock, ExternalLink } from 'lucide-react'
import { resolvePublicBookingRedirectUrl } from '@/lib/booking/public-booking-redirect'
import { MapsEmbedCard } from '@/components/MapsEmbedCard'
import { hasConfiguredGoogleMapsEmbed } from '@/lib/google-maps/parse-url'
import { landingDisplayImageUrl } from '@/lib/safeMediaUrl'
import { landingCardsGridClass, shouldStackLandingUnitCards } from '@/lib/landing-cards-grid'
import {
  getLocationAddressParts,
  googleMapsUrlsForLocation,
  type PublicBusinessLocation,
} from '../agenda/lib'
import { buildWhatsAppMeUrl } from '@/lib/phone/normalize-brazil-phone'

interface Props {
  units: {
    kicker: string | null
    title: string | null
    subtitle: string | null
    hours_text: string | null
    actions_heading: string | null
  }
  uiTexts: {
    btn_whatsapp: string
    btn_mapa: string
    btn_instagram: string
    btn_facebook: string
    btn_site: string
    unit_actions_heading: string
    unit_card_kicker: string
    unit_cta_whatsapp_hint: string
    unit_cta_map_hint: string
    unit_cta_instagram_hint: string
    unit_cta_facebook_hint: string
    unit_cta_website_hint: string
    whatsapp_message: string
  }
  locations: PublicBusinessLocation[]
}

function instagramHref(handleOrUrl: string | null) {
  if (!handleOrUrl) return null
  if (/^https?:\/\//i.test(handleOrUrl)) return handleOrUrl
  return `https://instagram.com/${handleOrUrl.replace(/^@+/, '')}`
}

function whatsappHref(digits: string | null, message: string) {
  return buildWhatsAppMeUrl(digits, message)
}

function countUnitCardActions(input: {
  loc: PublicBusinessLocation
  uiTexts: Props['uiTexts']
  mapsUrl: string | null | undefined
}): number {
  const { loc, uiTexts, mapsUrl } = input
  let count = 0
  if (resolvePublicBookingRedirectUrl(loc)) count++
  if (whatsappHref(loc.whatsapp, uiTexts.whatsapp_message)) count++
  if (mapsUrl) count++
  if (instagramHref(loc.instagram)) count++
  if (loc.facebook) count++
  if (loc.website) count++
  return count
}

export function LandingUnits({ units, uiTexts, locations }: Props) {
  if (locations.length === 0) return null

  const kicker = units.kicker?.trim() ?? ''
  const title = units.title?.trim() ?? ''
  const subtitle = units.subtitle?.trim() ?? ''
  const hoursText = units.hours_text?.trim() ?? ''
  const actionsHeading = units.actions_heading?.trim() ?? uiTexts.unit_actions_heading

  const unitLayoutMetrics = locations.map((loc) => {
    const maps = googleMapsUrlsForLocation({
      latitude: loc.latitude,
      longitude: loc.longitude,
      location: loc,
      placeLabel: loc.name,
      google_maps_url: loc.google_maps_url,
    })
    const hasMapsEmbed =
      hasConfiguredGoogleMapsEmbed(loc.google_maps_url) &&
      Boolean(maps?.embedMapsUrl && maps?.satelliteBrowseUrl)
    return {
      actionCount: countUnitCardActions({ loc, uiTexts, mapsUrl: maps?.mapsUrl }),
      hasMapsEmbed,
    }
  })

  const stackUnitCardsVertically = shouldStackLandingUnitCards(unitLayoutMetrics)

  const unitsGridClass = stackUnitCardsVertically
    ? 'grid grid-cols-1 gap-6 mx-auto w-full max-w-xl'
    : landingCardsGridClass(
        locations.length,
        'grid grid-cols-1 lg:grid-cols-2 gap-6 items-start',
        {
          gap: 'gap-6',
          oneMax: 'max-w-xl',
          twoMax: 'max-w-5xl',
          threeMax: 'max-w-5xl',
          threeCols: 'grid-cols-1 lg:grid-cols-2',
        },
      )

  return (
    <section
      className="lp-section"
      id="unidades"
      data-section-key="unidades"
      style={{ background: 'color-mix(in srgb, var(--lp-on-surface) 4%, var(--lp-surface))' }}
    >
      <div className="lp-container">
        <div className="text-center mb-10">
          {kicker ? <span className="lp-kicker">{kicker}</span> : null}
          {title ? <h2 className="lp-title">{title}</h2> : null}
          {subtitle && <p className="lp-subtitle mx-auto">{subtitle}</p>}
          {hoursText && (
            <p
              className="mt-4 text-sm font-medium"
              style={{ color: 'var(--lp-muted)', whiteSpace: 'pre-line' }}
            >
              {hoursText}
            </p>
          )}
        </div>

        <div className={unitsGridClass}>
          {locations.map((loc) => {
            const addressParts = getLocationAddressParts(loc)
            const placeLabel = loc.address_city || loc.name
            const unitCardKicker = uiTexts.unit_card_kicker.replace('{place}', placeLabel).trim()
            const maps = googleMapsUrlsForLocation({
              latitude: loc.latitude,
              longitude: loc.longitude,
              location: loc,
              placeLabel: loc.name,
              google_maps_url: loc.google_maps_url,
            })

            const wppHref = whatsappHref(loc.whatsapp, uiTexts.whatsapp_message)
            const igHref = instagramHref(loc.instagram)
            const fbHref = loc.facebook
            const siteHref = loc.website
            const bookingRedirectUrl = resolvePublicBookingRedirectUrl(loc)
            const coverUrl = landingDisplayImageUrl(loc.cover_url)
            const hasMapsEmbed =
              hasConfiguredGoogleMapsEmbed(loc.google_maps_url) &&
              Boolean(maps?.embedMapsUrl && maps?.satelliteBrowseUrl)

            return (
              <article key={loc.id} className="lp-card lp-unit-card">
                <div className="relative aspect-[16/9] bg-[color-mix(in_srgb,var(--lp-on-surface)_6%,transparent)]">
                  {coverUrl ? (
                    <Image
                      src={coverUrl}
                      alt={`Capa da unidade ${loc.name}`}
                      fill
                      className="object-cover"
                      unoptimized
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <MapPin className="w-10 h-10 text-white/40" />
                    </div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 p-5 text-white">
                    {unitCardKicker ? (
                      <p className="text-[10px] font-bold uppercase tracking-widest opacity-80">
                        {unitCardKicker}
                      </p>
                    ) : null}
                    <h3 className="lp-display text-2xl font-semibold leading-tight">{loc.name}</h3>
                  </div>
                </div>

                <div className="lp-unit-card__body">
                  {addressParts.length > 0 && (
                    <div className="flex items-start gap-3 text-sm" style={{ color: 'var(--lp-muted)' }}>
                      <MapPin className="w-4 h-4 mt-0.5 shrink-0" style={{ color: 'var(--lp-primary)' }} />
                      <span>{addressParts.join(', ')}</span>
                    </div>
                  )}
                  {hoursText && (
                    <div className="flex items-start gap-3 text-sm" style={{ color: 'var(--lp-muted)' }}>
                      <Clock className="w-4 h-4 mt-0.5 shrink-0" style={{ color: 'var(--lp-primary)' }} />
                      <span style={{ whiteSpace: 'pre-line' }}>{hoursText}</span>
                    </div>
                  )}

                  <div className="lp-unit-card__actions">
                    {actionsHeading ? (
                      <p
                        className="mb-2 text-[10px] font-bold uppercase tracking-widest"
                        style={{ color: 'var(--lp-muted)' }}
                      >
                        {actionsHeading}
                      </p>
                    ) : null}
                    <div className="lp-unit-actions">
                      {bookingRedirectUrl ? (
                        <a
                          href={bookingRedirectUrl}
                          className="lp-unit-action lp-unit-action--primary"
                          title={`Agendar em ${loc.name}`}
                        >
                          <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden />
                          Agendar nesta unidade
                        </a>
                      ) : null}
                      {wppHref && (
                        <a
                          href={wppHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="lp-unit-action lp-unit-action--primary"
                          title={uiTexts.unit_cta_whatsapp_hint.replace('{place}', placeLabel)}
                        >
                          <MessageCircle className="w-3.5 h-3.5 shrink-0" aria-hidden />
                          {uiTexts.btn_whatsapp}
                        </a>
                      )}
                      {maps?.mapsUrl && (
                        <a
                          href={maps.mapsUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="lp-unit-action lp-unit-action--outline"
                          title={uiTexts.unit_cta_map_hint.replace('{place}', placeLabel)}
                        >
                          <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden />
                          {uiTexts.btn_mapa}
                        </a>
                      )}
                      {igHref && (
                        <a
                          href={igHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="lp-unit-action lp-unit-action--outline"
                          title={uiTexts.unit_cta_instagram_hint.replace('{place}', placeLabel)}
                        >
                          <Instagram className="w-3.5 h-3.5 shrink-0" aria-hidden />
                          {uiTexts.btn_instagram}
                        </a>
                      )}
                      {fbHref && (
                        <a
                          href={fbHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="lp-unit-action lp-unit-action--outline"
                          title={uiTexts.unit_cta_facebook_hint.replace('{place}', placeLabel)}
                        >
                          <Facebook className="w-3.5 h-3.5 shrink-0" aria-hidden />
                          {uiTexts.btn_facebook}
                        </a>
                      )}
                      {siteHref && (
                        <a
                          href={siteHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="lp-unit-action lp-unit-action--outline"
                          title={uiTexts.unit_cta_website_hint.replace('{place}', placeLabel)}
                        >
                          <Globe className="w-3.5 h-3.5 shrink-0" aria-hidden />
                          {uiTexts.btn_site}
                        </a>
                      )}
                    </div>
                  </div>

                  {hasMapsEmbed && maps && (
                    <MapsEmbedCard
                      variant="landing"
                      roadmapSrc={maps.embedMapsUrl}
                      satelliteBrowseUrl={maps.satelliteBrowseUrl}
                      mapsOpenUrl={maps.mapsUrl}
                      locationName={loc.name}
                      iframeTitle={`Mapa — ${loc.name}`}
                      iframeClassName="w-full h-44 border-0"
                    />
                  )}
                </div>
              </article>
            )
          })}
        </div>
      </div>
    </section>
  )
}
