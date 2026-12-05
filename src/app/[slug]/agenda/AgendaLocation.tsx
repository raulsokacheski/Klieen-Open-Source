import { MapPin, Navigation, ExternalLink } from 'lucide-react'
import { resolvePublicBookingRedirectUrl } from '@/lib/booking/public-booking-redirect'
import { MapsEmbedCard } from '@/components/MapsEmbedCard'
import {
  getLocationAddressParts,
  type LocationMapItem,
  type PublicBusinessLocation,
} from './lib'

interface Props {
  allLocations: PublicBusinessLocation[]
  locationMapItems: LocationMapItem[]
}

export function AgendaLocation({ allLocations, locationMapItems }: Props) {
  if (allLocations.length === 0) return null

  return (
    <section className="space-y-4">
      <h2 className="px-1 text-xl font-extrabold tracking-tight text-on-surface">
        {allLocations.length === 1 ? 'Nossa localização' : 'Nossas unidades'}
      </h2>

      <div className="space-y-4">
        {allLocations.map((location) => {
          const addressParts = getLocationAddressParts(location)
          const map = locationMapItems.find((item) => item.id === location.id)
          const showEmbed = Boolean(map?.hasEmbed)
          const bookingRedirectUrl = resolvePublicBookingRedirectUrl(location)

          return (
            <article
              key={location.id}
              className="flex flex-col overflow-hidden rounded-[24px] border border-outline-variant/40 bg-surface-container-lowest shadow-ambient md:flex-row"
            >
              <div
                className={[
                  'flex flex-col justify-center p-6 sm:p-8',
                  showEmbed ? 'md:w-1/2' : 'w-full',
                ].join(' ')}
              >
                <div className="mb-2 flex items-center gap-2">
                  <h3 className="text-lg font-bold text-on-surface">{location.name}</h3>
                  {location.is_main && (
                    <span className="rounded-full bg-primary px-2 py-0.5 text-[9px] font-extrabold uppercase tracking-wider text-on-primary">
                      Principal
                    </span>
                  )}
                </div>

                {addressParts.length > 0 ? (
                  <p className="flex items-start gap-2 text-sm leading-relaxed text-on-surface-variant">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                    <span>{addressParts.join(', ')}</span>
                  </p>
                ) : (
                  <p className="text-sm italic text-outline">Endereço não informado.</p>
                )}

                {bookingRedirectUrl ? (
                  <a
                    href={bookingRedirectUrl}
                    className="mt-5 inline-flex w-fit items-center gap-2 rounded-full border-2 border-primary bg-primary px-5 py-2.5 text-sm font-bold text-on-primary transition-colors hover:brightness-110"
                  >
                    <ExternalLink className="h-4 w-4" />
                    Agendar nesta unidade
                  </a>
                ) : null}

                {map?.mapsUrl && (
                  <a
                    href={map.mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="mt-5 inline-flex w-fit items-center gap-2 rounded-full border-2 border-secondary px-5 py-2.5 text-sm font-bold text-secondary transition-colors hover:bg-secondary-container hover:text-on-secondary-container"
                  >
                    <Navigation className="h-4 w-4" />
                    Como chegar
                  </a>
                )}
              </div>

              {showEmbed && map && (
                <div className="h-56 w-full md:h-auto md:w-1/2">
                  <MapsEmbedCard
                    variant="agenda"
                    roadmapSrc={map.embedMapsUrl}
                    satelliteBrowseUrl={map.satelliteBrowseUrl}
                    mapsOpenUrl={map.mapsUrl}
                    locationName={location.name}
                    iframeTitle={`Mapa — ${location.name}`}
                    iframeClassName="w-full h-56 md:h-full min-h-[14rem] border-0"
                  />
                </div>
              )}
            </article>
          )
        })}
      </div>
    </section>
  )
}
