/**
 * Helpers shared by AgendaTemplate sub-components.
 * Pure functions only.
 */

import { parseGoogleMapsInput } from '@/lib/google-maps/parse-url'

import { getServiceLocationIds, formatServiceLocationBadge } from '@/lib/booking/service-location-scope'

export type PublicService = {
  id: string
  name: string
  duration_min: number
  price_cents: number | null
  image_url: string | null
  location_id?: string | null
  location_ids?: string[]
  is_campaign_only?: boolean
  /** Tag compacta quando o serviço não é global (ex.: Por unidade, 3 unidades). */
  location_scope_label?: string | null
  /** Tooltip com nomes das unidades vinculadas. */
  location_scope_title?: string | null
  /** @deprecated Preferir location_scope_label */
  location_name?: string | null
}

/** Preenche tags compactas de escopo por unidade (nomes completos só no tooltip). */
export function enrichServicesWithLocationNames(
  services: PublicService[],
  locations: Pick<PublicBusinessLocation, 'id' | 'name'>[]
): PublicService[] {
  const byId = new Map(locations.map(l => [l.id, l.name]))
  return services.map(s => {
    const badge = formatServiceLocationBadge(getServiceLocationIds(s), byId)
    return {
      ...s,
      location_scope_label: badge?.label ?? null,
      location_scope_title: badge?.title ?? null,
      location_name: null,
    }
  })
}

export type PublicBusinessLocation = {
  id: string
  name: string
  is_main: boolean
  address_street: string | null
  address_number: string | null
  address_complement: string | null
  address_district: string | null
  address_zip: string | null
  address_city: string | null
  address_state: string | null
  latitude: number | null
  longitude: number | null
  /** LP-only: redes sociais, site, WhatsApp e capa por unidade. Sem fallback. */
  instagram: string | null
  facebook: string | null
  website: string | null
  whatsapp: string | null
  cover_url: string | null
  /** URL direta da ficha do negócio no Google Maps, configurada pelo proprietário. */
  google_maps_url: string | null
  /** Quando true, agendamento publico redireciona para public_booking_redirect_url. */
  public_booking_redirect_enabled?: boolean | null
  public_booking_redirect_url?: string | null
}

export type UserAddress = {
  cep: string | null
  bairro: string | null
  cidade: string | null
  estado: string | null
}

export type WorkingDay = {
  day_of_week: number
  is_open: boolean
  open_time: string
  close_time: string
}

export type LocationMapItem = {
  id: string
  name: string
  isMain: boolean
  addressParts: string[]
  mapsUrl: string
  /** Embed (modo ruas). */
  embedMapsUrl: string
  /** Vista satélite: abrir no Google Maps (nova aba — embed não aceita modo satélite de forma estável). */
  satelliteBrowseUrl: string
  /** URL direta da ficha do negócio no Google Maps configurada pelo proprietário (prioridade sobre mapsUrl). */
  googleMapsUrl: string | null
  /** Só renderiza o mapa embed quando o proprietário configurou Google Maps (igual à LP). */
  hasEmbed: boolean
}


// ── Formatters ────────────────────────────────────────────────────────────────

export function formatPhone(digits: string) {
  const d = digits.replace(/\D/g, '')
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return digits
}

export function formatZip(digits: string) {
  const d = digits.replace(/\D/g, '')
  if (d.length === 8) return `${d.slice(0, 5)}-${d.slice(5)}`
  return digits
}

export function normalizeText(value: string | null | undefined) {
  if (!value) return ''
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toLowerCase()
}

export function normalizeDigits(value: string | null | undefined) {
  return (value ?? '').replace(/\D/g, '')
}


// ── Location helpers ─────────────────────────────────────────────────────────

/** Campos de endereço usados em `getLocationAddressParts` (ex.: agendamento público sem dados de LP). */
export type BusinessLocationAddress = Pick<
  PublicBusinessLocation,
  | 'address_street'
  | 'address_number'
  | 'address_complement'
  | 'address_district'
  | 'address_zip'
  | 'address_city'
  | 'address_state'
>

function firstAddressLine(location: BusinessLocationAddress): string | null {
  const street = location.address_street?.trim() ?? ''
  const num = location.address_number?.trim() ?? ''
  const comp = location.address_complement?.trim() ?? ''
  const base =
    street && num
      ? `${street}, ${num}`
      : street
        ? street
        : num
          ? num
          : ''
  if (!base && comp) return comp
  if (!base) return null
  return comp ? `${base} — ${comp}` : base
}

export function getLocationAddressParts(location: BusinessLocationAddress) {
  return [
    firstAddressLine(location),
    location.address_district?.trim() || null,
    location.address_city && location.address_state
      ? `${location.address_city.trim()} - ${location.address_state.trim()}`
      : null,
    location.address_zip ? `CEP ${formatZip(location.address_zip)}` : null,
  ].filter(Boolean) as string[]
}

/** Cidade (e UF, se houver) para exibição em destaque — ex.: à direita na lista de unidades. */
export function getLocationCityLabel(location: BusinessLocationAddress): string | null {
  const c = location.address_city?.trim()
  const s = location.address_state?.trim()
  if (c && s) return `${c} - ${s}`
  if (c) return c
  return null
}

/** Para query do Maps: só logradouro + número (sem complemento). */
function mapsQueryStreetNumberLine(location: BusinessLocationAddress): string | null {
  const street = location.address_street?.trim() ?? ''
  const num = location.address_number?.trim() ?? ''
  if (street && num) return `${street}, ${num}`
  if (street) return street
  if (num) return num
  return null
}

/**
 * Fragmentos apenas para links/embed do Google Maps (busca textual de fallback).
 * Sem bairro e sem complemento — costumam piorar ou desviar resultado em relação ao logradouro/CEP.
 */
export function getMapsSearchAddressParts(location: BusinessLocationAddress): string[] {
  const streetOnly = mapsQueryStreetNumberLine(location)
  const cityLine =
    location.address_city?.trim() && location.address_state?.trim()
      ? `${location.address_city.trim()} - ${location.address_state.trim()}`
      : null
  const cep = location.address_zip ? `CEP ${formatZip(location.address_zip)}` : null

  return [streetOnly, cityLine, cep].filter(Boolean) as string[]
}

/** Grau com precisão suficiente para fachada; evita vírgulas flutuantes longas na URL. */
function coordDegreeStr(n: number): string {
  return String(Number(n.toFixed(8)))
}

function coordsPair(lat: number, lng: number): string {
  return `${coordDegreeStr(lat)},${coordDegreeStr(lng)}`
}

/** Rótulo curto para o segmento `/place/.../` nos links externos (nome da unidade). */
function mapsPlaceSegment(raw: string | null | undefined): string {
  const s = String(raw ?? 'Local')
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/[/\\]+/g, '-')
    .slice(0, 80)
    .trim()
  return s.length > 0 ? s : 'Local'
}

/** iframe embed público (`output=embed`). Busca apenas por texto (sem coords). */
function buildMapsEmbedHref(qParam: string, z?: number): string {
  const url = new URL('https://www.google.com/maps')
  url.searchParams.set('q', qParam)
  if (typeof z === 'number' && Number.isFinite(z)) {
    url.searchParams.set('z', String(Math.round(z)))
  }
  url.searchParams.set('output', 'embed')
  url.searchParams.set('hl', 'pt-BR')
  return url.toString()
}

/**
 * Embed quando há lat/lng: `ll` + `q` iguais reduz snapshot “puxando” para outro POI perto das coordenadas.
 * Zoom 18 para aproximar prédio em ruas/satélite.
 */
function buildMapsEmbedHrefFromCoords(lat: number, lng: number): string {
  const pair = coordsPair(lat, lng)
  const url = new URL('https://www.google.com/maps')
  url.searchParams.set('ll', pair)
  url.searchParams.set('q', pair)
  url.searchParams.set('z', '18')
  url.searchParams.set('output', 'embed')
  url.searchParams.set('hl', 'pt-BR')
  return url.toString()
}

/**
 * Link página completa: `/place/` + nome ajuda na identificação; câmera em `@lat,lng,z` fixa melhor âncora visual.
 */
function buildBrowseUrlFromCoords(lat: number, lng: number, placeLabel?: string | null): string {
  const seg = mapsPlaceSegment(placeLabel).replace(/ /g, '+')
  const zoom = '18'
  return `https://www.google.com/maps/place/${seg}/@${coordDegreeStr(lat)},${coordDegreeStr(lng)},${zoom}z?hl=pt-BR`
}

/** Nova aba para satélite: câmera `@lat,lng` + `t=k` tende a bater mais com imagem da fachada do que só `q=lat,lng`. */
function buildSatelliteBrowseUrlFromCoords(lat: number, lng: number): string {
  return `https://www.google.com/maps/@${coordDegreeStr(lat)},${coordDegreeStr(lng)},19z?hl=pt-BR&t=k`
}

/** Fallback sem coords: mesmo `t=k`; imagem menos precisa que pin manual gravado na unidade. */
function buildSatelliteBrowseUrl(query: string, z?: number): string {
  const url = new URL('https://www.google.com/maps')
  url.searchParams.set('q', query)
  if (typeof z === 'number' && Number.isFinite(z)) {
    url.searchParams.set('z', String(Math.round(z)))
  }
  url.searchParams.set('hl', 'pt-BR')
  url.searchParams.set('t', 'k')
  return url.toString()
}

function textQueryForLocation(opts: {
  location: BusinessLocationAddress
  placeLabel?: string | null
}): string | null {
  const core = getMapsSearchAddressParts(opts.location).map((s) => s.trim()).filter(Boolean)
  const namePrefix = opts.placeLabel?.trim() ?? ''
  const textQuery = [...(namePrefix ? [namePrefix] : []), ...core, 'Brasil'].join(', ').trim()
  if (!textQuery || textQuery === 'Brasil') return null
  return textQuery
}

function mapsOpenUrlFromTextQuery(textQuery: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(textQuery)}`
}

/**
 * URLs do Google Maps.
 * Prioriza `google_maps_url` salvo (embed / link longo). Depois lat/lng; por fim busca textual estável.
 */
export function googleMapsUrlsForLocation(opts: {
  latitude: number | null | undefined
  longitude: number | null | undefined
  location: BusinessLocationAddress
  /** Nome da unidade no link `/place/` (somente quando há coords). */
  placeLabel?: string | null
  /** URL ou iframe do Google Maps configurados pelo proprietário. */
  google_maps_url?: string | null
}): {
  mapsUrl: string
  embedMapsUrl: string
  satelliteBrowseUrl: string
} | null {
  const rawSaved = opts.google_maps_url?.trim()
  if (rawSaved) {
    const parsed = parseGoogleMapsInput(rawSaved)
    if (parsed.kind === 'iframe') {
      const tq = textQueryForLocation(opts)
      const mapsUrl =
        tq != null
          ? mapsOpenUrlFromTextQuery(tq)
          : opts.placeLabel?.trim()
            ? mapsOpenUrlFromTextQuery(`${opts.placeLabel.trim()}, Brasil`)
            : parsed.shareUrl
      const lat = opts.latitude
      const lng = opts.longitude
      const hasCoords =
        lat != null &&
        lng != null &&
        Number.isFinite(lat) &&
        Number.isFinite(lng) &&
        Math.abs(lat) <= 90 &&
        Math.abs(lng) <= 180
      const satelliteBrowseUrl = hasCoords
        ? buildSatelliteBrowseUrlFromCoords(lat, lng)
        : tq != null
          ? buildSatelliteBrowseUrl(tq, 16)
          : opts.placeLabel?.trim()
            ? buildSatelliteBrowseUrl(`${opts.placeLabel.trim()}, Brasil`, 12)
            : mapsUrl
      return {
        mapsUrl,
        embedMapsUrl: parsed.embedSrc,
        satelliteBrowseUrl,
      }
    }
    if (parsed.kind === 'long-url') {
      return {
        mapsUrl: parsed.shareUrl,
        embedMapsUrl: parsed.embedSrc,
        satelliteBrowseUrl: buildSatelliteBrowseUrlFromCoords(parsed.lat, parsed.lng),
      }
    }
    if (parsed.kind === 'long-url-no-coords') {
      const tq = textQueryForLocation(opts)
      const satelliteBrowseUrl =
        tq != null
          ? buildSatelliteBrowseUrl(tq, 16)
          : opts.placeLabel?.trim()
            ? buildSatelliteBrowseUrl(`${opts.placeLabel.trim()}, Brasil`, 12)
            : buildSatelliteBrowseUrl('Brasil', 4)
      return {
        mapsUrl: parsed.shareUrl,
        embedMapsUrl: parsed.embedSrc,
        satelliteBrowseUrl,
      }
    }
  }

  const lat = opts.latitude
  const lng = opts.longitude
  const hasCoords =
    lat != null &&
    lng != null &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180

  if (hasCoords) {
    return {
      mapsUrl: buildBrowseUrlFromCoords(lat, lng, opts.placeLabel),
      embedMapsUrl: buildMapsEmbedHrefFromCoords(lat, lng),
      satelliteBrowseUrl: buildSatelliteBrowseUrlFromCoords(lat, lng),
    }
  }

  const textQuery = textQueryForLocation(opts)
  if (!textQuery) return null

  return {
    mapsUrl: mapsOpenUrlFromTextQuery(textQuery),
    embedMapsUrl: buildMapsEmbedHref(textQuery, 16),
    satelliteBrowseUrl: buildSatelliteBrowseUrl(textQuery, 16),
  }
}

export function pickBestLocation(
  locations: PublicBusinessLocation[],
  userAddress: UserAddress | null,
) {
  if (locations.length === 0) return null

  const mainLocation = locations.find((location) => location.is_main) ?? locations[0]

  const hasUserAddress =
    !!normalizeDigits(userAddress?.cep) ||
    !!normalizeText(userAddress?.bairro) ||
    !!normalizeText(userAddress?.cidade) ||
    !!normalizeText(userAddress?.estado)

  if (!hasUserAddress) return mainLocation

  const userZip = normalizeDigits(userAddress?.cep)
  const userDistrict = normalizeText(userAddress?.bairro)
  const userCity = normalizeText(userAddress?.cidade)
  const userState = normalizeText(userAddress?.estado)

  let best = mainLocation
  let bestScore = Number.POSITIVE_INFINITY

  for (const location of locations) {
    const locationZip = normalizeDigits(location.address_zip)
    const locationDistrict = normalizeText(location.address_district)
    const locationCity = normalizeText(location.address_city)
    const locationState = normalizeText(location.address_state)

    let score = location.is_main ? 0 : 1

    if (userState && locationState) {
      score += userState === locationState ? -30 : 60
    }
    if (userCity && locationCity) {
      score += userCity === locationCity ? -40 : 40
    }
    if (userDistrict && locationDistrict) {
      score += userDistrict === locationDistrict ? -15 : 10
    }

    if (userZip && locationZip) {
      if (userZip === locationZip) {
        score -= 50
      } else {
        const userZipValue = Number(userZip)
        const locationZipValue = Number(locationZip)
        if (!Number.isNaN(userZipValue) && !Number.isNaN(locationZipValue)) {
          score += Math.min(Math.abs(userZipValue - locationZipValue) / 1000, 30)
        }
      }
    } else {
      score += 8
    }

    if (score < bestScore) {
      bestScore = score
      best = location
    }
  }

  return best
}


// ── Hours helpers ────────────────────────────────────────────────────────────

export function timeMins(t: string | null | undefined): number | null {
  if (!t) return null
  const parts = t.split(':').map(Number)
  return parts[0] * 60 + (parts[1] ?? 0)
}

export const DAY_NAMES_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'] as const

export function computeOpenStatus(workingDays: WorkingDay[] | null) {
  const now = new Date()
  const DOW_TODAY = now.getDay()
  const todayRow = workingDays?.find((d) => d.day_of_week === DOW_TODAY)
  const isOpenToday = todayRow?.is_open ?? false

  const nowMins = now.getHours() * 60 + now.getMinutes()
  const todayOpenMins = timeMins(todayRow?.open_time)
  const todayCloseMins = timeMins(todayRow?.close_time)
  const isOpenNow =
    isOpenToday &&
    todayOpenMins !== null &&
    todayCloseMins !== null &&
    nowMins >= todayOpenMins &&
    nowMins < todayCloseMins

  let openStatusHint: string | null = null
  if (isOpenNow && todayCloseMins !== null) {
    openStatusHint = `Fecha às ${pad(Math.floor(todayCloseMins / 60))}:${pad(todayCloseMins % 60)}`
  } else if (isOpenToday && todayOpenMins !== null && nowMins < todayOpenMins) {
    openStatusHint = `Abre às ${pad(Math.floor(todayOpenMins / 60))}:${pad(todayOpenMins % 60)}`
  } else if (!isOpenNow && workingDays && workingDays.length > 0) {
    for (let i = 1; i <= 7; i++) {
      const nextDow = (DOW_TODAY + i) % 7
      const nextDay = workingDays.find((d) => d.day_of_week === nextDow)
      if (nextDay?.is_open) {
        const om = timeMins(nextDay.open_time)
        if (om !== null) {
          const hs = pad(Math.floor(om / 60))
          const ms = pad(om % 60)
          openStatusHint =
            i === 1 ? `Abre amanhã às ${hs}:${ms}` : `Abre ${DAY_NAMES_SHORT[nextDow]} às ${hs}:${ms}`
        }
        break
      }
    }
  }

  return { todayDow: DOW_TODAY, todayRow, isOpenToday, isOpenNow, openStatusHint }
}

function pad(n: number) {
  return String(n).padStart(2, '0')
}
