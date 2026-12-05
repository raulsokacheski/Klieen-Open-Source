/**
 * Server-side geocoding via Nominatim (OpenStreetMap).
 * No API key required. Respects Nominatim ToS: max 1 req/sec, User-Agent set.
 */

export interface GeoCoords {
  latitude: number
  longitude: number
}

type NominatimResult = {
  lat?: string
  lon?: string
  display_name?: string
  address?: {
    road?: string
    pedestrian?: string
    footway?: string
    city?: string
    town?: string
    village?: string
    state?: string
    state_code?: string
    postcode?: string
  }
}

function normalizeText(value: string | null | undefined): string {
  return (value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

function normalizedDigits(value: string | null | undefined): string {
  return (value ?? '').replace(/\D/g, '')
}

function buildStreetLine(params: {
  street: string
  number?: string | null
  complement?: string | null
}): string {
  const { street, number, complement } = params
  let line = number?.trim() ? `${street.trim()}, ${number.trim()}` : street.trim()
  const comp = complement?.trim()
  if (comp) line = `${line} — ${comp}`
  return line
}

function scoreCandidate(
  candidate: NominatimResult,
  context: {
    street?: string | null
    city?: string | null
    state?: string | null
    zip?: string | null
  }
): number {
  const expectedStreet = normalizeText(context.street)
  const expectedCity = normalizeText(context.city)
  const expectedState = normalizeText(context.state)
  const expectedZip = normalizedDigits(context.zip)

  const cAddress = candidate.address ?? {}
  const candidateStreet = normalizeText(
    cAddress.road ?? cAddress.pedestrian ?? cAddress.footway ?? candidate.display_name ?? ''
  )
  const candidateCity = normalizeText(cAddress.city ?? cAddress.town ?? cAddress.village)
  const candidateState = normalizeText(cAddress.state)
  const candidateStateCode = normalizeText(cAddress.state_code)
  const candidateZip = normalizedDigits(cAddress.postcode)

  let score = 0

  if (expectedZip && candidateZip) {
    if (candidateZip === expectedZip) score += 120
    else if (candidateZip.startsWith(expectedZip.slice(0, 5))) score += 20
    else score -= 120
  }

  if (expectedCity && candidateCity) {
    if (candidateCity === expectedCity) score += 60
    else if (candidateCity.includes(expectedCity) || expectedCity.includes(candidateCity)) score += 20
    else score -= 60
  }

  if (expectedState) {
    const stateMatches =
      candidateState === expectedState ||
      candidateState.includes(expectedState) ||
      expectedState.includes(candidateState) ||
      candidateStateCode === expectedState
    if (stateMatches) score += 25
    else score -= 25
  }

  if (expectedStreet && candidateStreet) {
    if (candidateStreet === expectedStreet) score += 45
    else if (candidateStreet.includes(expectedStreet) || expectedStreet.includes(candidateStreet))
      score += 20
    else score -= 20
  }

  return score
}

async function nominatimFetch(
  searchUrl: string,
  context: {
    street?: string | null
    city?: string | null
    state?: string | null
    zip?: string | null
  }
): Promise<GeoCoords | null> {
  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 8000)

    const res = await fetch(searchUrl, {
      headers: {
        'User-Agent': 'AgendaApp/1.0 (contact@agendaapp.com)',
        'Accept-Language': 'pt-BR,pt;q=0.9',
      },
      cache: 'no-store',
      signal: controller.signal,
    })
    clearTimeout(timer)

    if (!res.ok) return null

    const data = (await res.json()) as NominatimResult[]
    if (!Array.isArray(data) || data.length === 0) return null

    let best: { latitude: number; longitude: number; score: number } | null = null
    for (const row of data.slice(0, 5)) {
      const latitude = Number.parseFloat(row.lat ?? '')
      const longitude = Number.parseFloat(row.lon ?? '')
      if (Number.isNaN(latitude) || Number.isNaN(longitude)) continue

      const score = scoreCandidate(row, context)
      if (!best || score > best.score) {
        best = { latitude, longitude, score }
      }
    }

    if (!best) return null
    return { latitude: best.latitude, longitude: best.longitude }
  } catch {
    return null
  }
}

/**
 * Busca estruturada: Nominatim documenta usar `street` + `postalcode` + `city` (+ `state`)
 * em vez de só `q`, para âncoras melhores neste cenário (**rua, número e CEP**).
 */
async function tryStructuredSearch(params: {
  streetLine: string
  postalcode: string
  city: string
  state: string | null
}): Promise<GeoCoords | null> {
  const url = new URL('https://nominatim.openstreetmap.org/search')
  url.searchParams.set('format', 'json')
  url.searchParams.set('limit', '5')
  url.searchParams.set('addressdetails', '1')
  url.searchParams.set('countrycodes', 'br')
  url.searchParams.set('street', params.streetLine)
  url.searchParams.set('postalcode', params.postalcode)
  url.searchParams.set('city', params.city)
  const uf = params.state?.trim()
  if (uf) url.searchParams.set('state', uf.length <= 2 ? uf.toUpperCase() : uf)
  url.searchParams.set('country', 'Brazil')

  return nominatimFetch(url.toString(), {
    street: params.streetLine,
    city: params.city,
    state: params.state,
    zip: params.postalcode,
  })
}

/**
 * Texto livre: **rua + número + complemento**, depois **CEP**, bairro, cidade, UF — CEP já após linha ajuda OSM.
 */
async function tryFreeformSearch(params: {
  street?: string | null
  number?: string | null
  complement?: string | null
  district?: string | null
  city?: string | null
  state?: string | null
  zip?: string | null
}): Promise<GeoCoords | null> {
  const cepDigits = (params.zip ?? '').replace(/\D/g, '')
  const hasCep = cepDigits.length === 8

  const parts: string[] = []
  const st = params.street?.trim()

  if (st) parts.push(buildStreetLine({ street: st, number: params.number, complement: params.complement }))

  if (hasCep) {
    parts.push(`CEP ${cepDigits.slice(0, 5)}-${cepDigits.slice(5)}`)
  }

  const dist = params.district?.trim()
  if (dist) parts.push(dist)

  const cityTrim = params.city?.trim() ?? ''
  if (cityTrim) parts.push(cityTrim)

  const uf = params.state?.trim()
  if (uf) parts.push(uf.length <= 2 ? uf.toUpperCase() : uf)

  parts.push('Brasil')

  const url = new URL('https://nominatim.openstreetmap.org/search')
  url.searchParams.set('format', 'json')
  url.searchParams.set('limit', '5')
  url.searchParams.set('addressdetails', '1')
  url.searchParams.set('countrycodes', 'br')
  url.searchParams.set('q', parts.join(', '))

  return nominatimFetch(url.toString(), {
    street: params.street,
    city: params.city,
    state: params.state,
    zip: params.zip,
  })
}

/**
 * Busca apenas pelo CEP (código postal brasileiro de 8 dígitos).
 * Nominatim retorna o centróide do logradouro/área do CEP — muito confiável no Brasil.
 */
async function tryPostalCodeOnlySearch(postalcode: string): Promise<GeoCoords | null> {
  const url = new URL('https://nominatim.openstreetmap.org/search')
  url.searchParams.set('format', 'json')
  url.searchParams.set('limit', '3')
  url.searchParams.set('addressdetails', '1')
  url.searchParams.set('countrycodes', 'br')
  url.searchParams.set('postalcode', postalcode)
  url.searchParams.set('country', 'Brazil')

  return nominatimFetch(url.toString(), { zip: postalcode })
}

/**
 * Busca somente pela cidade — último recurso quando nenhuma outra estratégia retornar resultado.
 * Retorna o centro da cidade para pelo menos posicionar o mapa na região correta.
 */
async function tryCityOnlySearch(city: string, state?: string | null): Promise<GeoCoords | null> {
  const url = new URL('https://nominatim.openstreetmap.org/search')
  url.searchParams.set('format', 'json')
  url.searchParams.set('limit', '3')
  url.searchParams.set('addressdetails', '1')
  url.searchParams.set('countrycodes', 'br')
  url.searchParams.set('city', city)
  if (state?.trim()) url.searchParams.set('state', state.trim().length <= 2 ? state.trim().toUpperCase() : state.trim())
  url.searchParams.set('country', 'Brazil')

  return nominatimFetch(url.toString(), { city, state })
}

/**
 * Endereço BR: tenta em cascata para máxima confiabilidade:
 * 1. CEP apenas (mais confiável para o Brasil — identifica o logradouro unicamente)
 * 2. Busca estruturada (rua + CEP + cidade)
 * 3. Busca em texto livre
 * 4. Cidade apenas (último recurso — posiciona o mapa na região)
 */
export async function geocodeAddress(params: {
  street?: string | null
  number?: string | null
  complement?: string | null
  district?: string | null
  city?: string | null
  state?: string | null
  zip?: string | null
}): Promise<GeoCoords | null> {
  const cepDigits = (params.zip ?? '').replace(/\D/g, '')
  const hasCep = cepDigits.length === 8
  const cityTrim = params.city?.trim() ?? ''
  const streetTrim = params.street?.trim() ?? ''

  if (!cityTrim && !hasCep) return null

  // 1. CEP-only — most reliable for Brazilian addresses
  if (hasCep) {
    const byZip = await tryPostalCodeOnlySearch(cepDigits)
    if (byZip) return byZip
  }

  const streetLineForStructured = streetTrim
    ? params.number?.trim()
      ? `${streetTrim}, ${params.number.trim()}`
      : streetTrim
    : ''

  // 2. Structured search (street + CEP + city)
  if (streetTrim && hasCep && cityTrim && streetLineForStructured) {
    const s = await tryStructuredSearch({
      streetLine: streetLineForStructured,
      postalcode: cepDigits,
      city: cityTrim,
      state: params.state ?? null,
    })
    if (s) return s
  }

  // 3. Freeform text query
  const freeform = await tryFreeformSearch(params)
  if (freeform) return freeform

  // 4. City-only fallback — at least places the map in the right region
  if (cityTrim) {
    return tryCityOnlySearch(cityTrim, params.state)
  }

  return null
}
