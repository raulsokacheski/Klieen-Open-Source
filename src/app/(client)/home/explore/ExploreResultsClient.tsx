'use client'

import { useState, useEffect, useMemo } from 'react'
import Link from 'next/link'
import { Building2, MapPin, Sparkles, Navigation, AlertCircle } from 'lucide-react'
import type { DiscoverBusiness } from '@/lib/actions/business'

// ── Types ─────────────────────────────────────────────────────────────────────

type UserLocation = { city: string | null; state: string | null }

type GeoState =
  | { status: 'idle' }
  | { status: 'locating' }
  | { status: 'granted'; lat: number; lng: number }
  | { status: 'denied' }
  /** Busca com cidade+UF: não chama a API de geolocalização (evita km absurdos com GPS falso). */
  | { status: 'bypass' }

// ── Helpers ───────────────────────────────────────────────────────────────────

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371 // Earth radius in km
  const dLat = ((lat2 - lat1) * Math.PI) / 180
  const dLng = ((lng2 - lng1) * Math.PI) / 180
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

function formatDistance(km: number): string {
  if (km < 1) return `${Math.round(km * 1000)} m`
  if (km < 10) return `${km.toFixed(1).replace('.', ',')} km`
  return `${Math.round(km)} km`
}

function normalize(v: string | null | undefined): string {
  return (v ?? '').trim().toLowerCase()
}

function proximityLabel(businessCity: string, businessState: string, userLocation: UserLocation): string | null {
  const userCity = normalize(userLocation.city)
  const userState = normalize(userLocation.state)
  const city = normalize(businessCity)
  const state = normalize(businessState)

  if (userCity && userState && city === userCity && state === userState) return 'Na sua cidade'
  if (userState && state === userState) return 'No seu estado'
  return null
}

function normalizeCityName(v: string): string {
  return (v ?? '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
}

/**
 * Cidade/UF do formulário de busca batem com o card: não confiar no GPS (VPN, desktop, imprecisão).
 */
function searchContextMatchesCard(
  searchCity: string,
  searchState: string,
  cardCity: string,
  cardState: string,
): boolean {
  const sState = (searchState ?? '').trim().toUpperCase()
  const cState = (cardState ?? '').trim().toUpperCase()
  if (!sState || !cState) return false
  if (sState !== cState) return false
  const sCity = normalizeCityName(searchCity)
  const cCity = normalizeCityName(cardCity)
  if (!sCity || !cCity) return false
  if (sCity === cCity) return true
  // tolera abreviação / pequena diferença
  if (cCity.includes(sCity) || sCity.includes(cCity)) return true
  return false
}

// ── Component ─────────────────────────────────────────────────────────────────

type SearchContext = { city: string; state: string }

type Props = {
  businesses: DiscoverBusiness[]
  userLocation: UserLocation
  /** Cidade/UF usados na busca (sede do filtro) — alinha expectativa e evita “800 km” com GPS falso. */
  searchContext?: SearchContext
}

export function ExploreResultsClient({ businesses, userLocation, searchContext }: Props) {
  const [geo, setGeo] = useState<GeoState>({ status: 'idle' })

  const searchHasCityState =
    (searchContext?.city ?? '').trim() !== '' && (searchContext?.state ?? '').trim() !== ''

  useEffect(() => {
    if (searchHasCityState) {
      setGeo({ status: 'bypass' })
      return
    }
    if (!navigator.geolocation) {
      setGeo({ status: 'denied' })
      return
    }
    setGeo({ status: 'locating' })
    navigator.geolocation.getCurrentPosition(
      (pos) => setGeo({ status: 'granted', lat: pos.coords.latitude, lng: pos.coords.longitude }),
      () => setGeo({ status: 'denied' }),
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30_000 },
    )
  }, [searchHasCityState])

  /** Com cidade+UF no filtro, o GPS muitas vezes aponta longe (desktop/VPN) — manter ordem do servidor. */
  const canSortByDeviceGeo = geo.status === 'granted' && !searchHasCityState

  const sorted = useMemo(() => {
    if (geo.status !== 'granted' || !canSortByDeviceGeo) return businesses
    return [...businesses].sort((a, b) => {
      const aDist =
        a.latitude != null && a.longitude != null ? haversineKm(geo.lat, geo.lng, a.latitude, a.longitude) : Infinity
      const bDist =
        b.latitude != null && b.longitude != null ? haversineKm(geo.lat, geo.lng, b.latitude, b.longitude) : Infinity
      return aDist - bDist
    })
  }, [businesses, geo, canSortByDeviceGeo])

  if (businesses.length === 0) {
    return (
      <section className="rounded-3xl border border-outline-variant/40 bg-surface-container-lowest p-8 text-center shadow-ambient">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10">
          <Sparkles className="h-6 w-6 text-primary" />
        </div>
        <h2 className="text-lg font-bold text-on-surface">Nenhum negócio encontrado</h2>
        <p className="mt-1 text-sm text-on-surface-variant">
          Tente ajustar a cidade, UF, nome da clínica, profissão ou área de atuação para encontrar mais opções.
        </p>
      </section>
    )
  }

  return (
    <div className="space-y-4">
      {geo.status === 'locating' && (
        <div className="flex items-center gap-2 rounded-xl border border-outline-variant/40 bg-surface-container-low px-4 py-2.5 text-sm text-on-surface-variant">
          <Navigation className="h-4 w-4 animate-pulse text-primary" />
          Calculando distâncias com base na sua localização…
        </div>
      )}
      {canSortByDeviceGeo && (
        <div className="flex items-center gap-2 rounded-xl border border-primary/30 bg-primary/5 px-4 py-2.5 text-sm text-primary">
          <Navigation className="h-4 w-4" />
          Resultados ordenados pela distância do seu aparelho
        </div>
      )}
      {geo.status === 'denied' && (
        <div className="flex items-center gap-2 rounded-xl border border-outline-variant/40 bg-surface-container-low px-4 py-2.5 text-sm text-on-surface-variant">
          <AlertCircle className="h-4 w-4" />
          Localização não disponível — usando cidade do seu perfil
        </div>
      )}

      <section className="grid grid-cols-1 gap-3 sm:gap-4 xl:grid-cols-2">
        {sorted.map((business) => {
          const cardCity = business.display_city || business.city
          const cardState = business.display_state || business.state
          const proximity = proximityLabel(cardCity, cardState, userLocation)

          const inSearchRegion =
            searchContext != null && searchContextMatchesCard(searchContext.city, searchContext.state, cardCity, cardState)

          let distKm: number | null = null
          if (geo.status === 'granted' && !inSearchRegion && business.latitude != null && business.longitude != null) {
            distKm = haversineKm(geo.lat, geo.lng, business.latitude, business.longitude)
          }

          const sameCityByProfile =
            userLocation.city &&
            userLocation.state &&
            normalize(cardCity) === normalize(userLocation.city) &&
            normalize(cardState) === normalize(userLocation.state)
          if (distKm != null && sameCityByProfile && distKm > 40) {
            distKm = null
          }

          return (
            <article
              key={business.list_key}
              className="rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-4 shadow-ambient sm:p-5"
            >
              <div className="flex items-start justify-between gap-3 min-w-0">
                <div className="min-w-0">
                  <p className="truncate text-base font-bold text-on-surface">{business.display_name}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-on-surface-variant">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" />
                      {cardCity}
                      {cardCity && cardState ? ', ' : ''}
                      {cardState}
                    </span>
                    {business.profession && (
                      <span className="rounded-full bg-primary/10 px-2 py-0.5 text-primary">
                        {business.profession}
                      </span>
                    )}
                    {business.practice_areas.map((a) => (
                      <span
                        key={a}
                        className="rounded-full border border-primary/20 bg-primary/5 px-2 py-0.5 text-primary"
                      >
                        {a}
                      </span>
                    ))}
                    {!business.profession &&
                      business.practice_areas.length === 0 &&
                      business.specialty && (
                        <span className="rounded-full bg-primary/10 px-2 py-0.5 text-primary">
                          {business.specialty}
                        </span>
                      )}
                    {distKm != null ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-secondary-container/50 px-2 py-0.5 text-secondary">
                        <Navigation className="h-3 w-3" />
                        {formatDistance(distKm)}
                      </span>
                    ) : inSearchRegion ? (
                      <span className="rounded-full bg-secondary-container/50 px-2 py-0.5 text-secondary">
                        Compatível com o filtro
                      </span>
                    ) : proximity ? (
                      <span className="rounded-full bg-secondary-container/50 px-2 py-0.5 text-secondary">
                        {proximity}
                      </span>
                    ) : null}
                  </div>
                </div>

                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Building2 className="h-5 w-5" />
                </span>
              </div>

              {business.description && (
                <p className="mt-3 line-clamp-2 text-sm text-on-surface-variant">
                  {business.description}
                </p>
              )}

              <div className="mt-4">
                <Link
                  href={`/${business.slug}`}
                  className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary transition-opacity hover:opacity-90 sm:w-auto sm:justify-start"
                >
                  Ver perfil
                </Link>
              </div>
            </article>
          )
        })}
      </section>
    </div>
  )
}
