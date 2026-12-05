/**
 * Pure helpers to parse Google Maps links / embed HTML pasted by users.
 * No network calls (short URLs must be resolved server-side).
 */

export type ParsedGoogleMapsInput =
  | {
      kind: 'empty'
      embedSrc: null
      shareUrl: null
      lat: null
      lng: null
      zoom: null
    }
  | {
      kind: 'invalid'
      embedSrc: null
      shareUrl: null
      lat: null
      lng: null
      zoom: null
    }
  | {
      kind: 'iframe'
      embedSrc: string
      shareUrl: string
      lat: null
      lng: null
      zoom: null
    }
  | {
      kind: 'short-url'
      embedSrc: null
      shareUrl: string
      lat: null
      lng: null
      zoom: null
    }
  | {
      kind: 'long-url'
      embedSrc: string
      shareUrl: string
      lat: number
      lng: number
      zoom: number
    }
  | {
      kind: 'long-url-no-coords'
      embedSrc: string
      shareUrl: string
      lat: null
      lng: null
      zoom: null
    }

const AT_COORDS_RE = /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?),(\d+(?:\.\d+)?)z\b/

function coordDegreeStr(n: number): string {
  return String(Number(n.toFixed(8)))
}

function coordsPair(lat: number, lng: number): string {
  return `${coordDegreeStr(lat)},${coordDegreeStr(lng)}`
}

/** Public embed from lat/lng (same strategy as agenda public helpers). */
export function buildEmbedUrlFromCoords(lat: number, lng: number, zoom = 18): string {
  const pair = coordsPair(lat, lng)
  const url = new URL('https://www.google.com/maps')
  url.searchParams.set('ll', pair)
  url.searchParams.set('q', pair)
  url.searchParams.set('z', String(Math.round(zoom)))
  url.searchParams.set('output', 'embed')
  url.searchParams.set('hl', 'pt-BR')
  return url.toString()
}

function extractIframeSrc(html: string): string | null {
  const m = html.match(/<iframe[^>]+src\s*=\s*["']([^"']+)["']/i)
  if (!m?.[1]) return null
  const src = m[1].trim()
  if (!/^https?:\/\/(www\.)?google\.(com|com\.br)\/maps\/embed/i.test(src)) return null
  return src
}

function isShortMapsHost(host: string): boolean {
  const h = host.toLowerCase()
  return h === 'maps.app.goo.gl' || h === 'goo.gl' || h === 'maps.goo.gl'
}

function isGoogleMapsHost(host: string): boolean {
  const h = host.toLowerCase()
  return (
    h.endsWith('google.com') ||
    h.endsWith('google.com.br') ||
    h === 'maps.google.com' ||
    h === 'maps.google.com.br'
  )
}

/**
 * Parse coords from a Google Maps place URL path (…/@lat,lng,17z/…).
 */
export function parseAtCoordsFromUrlString(raw: string): {
  lat: number
  lng: number
  zoom: number
} | null {
  const m = raw.match(AT_COORDS_RE)
  if (!m) return null
  const lat = Number.parseFloat(m[1])
  const lng = Number.parseFloat(m[2])
  const zoom = Number.parseFloat(m[3])
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || !Number.isFinite(zoom)) return null
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null
  return { lat, lng, zoom }
}

function normalizeHttpsUrl(raw: string): string | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  try {
    const u = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`)
    return u.toString()
  } catch {
    return null
  }
}

/**
 * Extract first Google Maps embed `src` from pasted HTML, or null.
 */
export function extractGoogleMapsEmbedSrcFromHtml(html: string): string | null {
  return extractIframeSrc(html)
}

/**
 * Main entry: classify pasted content and derive embed / share URLs when possible.
 */
export function parseGoogleMapsInput(raw: string): ParsedGoogleMapsInput {
  const trimmed = raw.trim()
  if (!trimmed) {
    return {
      kind: 'empty',
      embedSrc: null,
      shareUrl: null,
      lat: null,
      lng: null,
      zoom: null,
    }
  }

  // HTML embed
  if (/<iframe/i.test(trimmed)) {
    const src = extractIframeSrc(trimmed)
    if (!src) {
      return {
        kind: 'invalid',
        embedSrc: null,
        shareUrl: null,
        lat: null,
        lng: null,
        zoom: null,
      }
    }
    return {
      kind: 'iframe',
      embedSrc: src,
      shareUrl: src,
      lat: null,
      lng: null,
      zoom: null,
    }
  }

  const httpsUrl = normalizeHttpsUrl(trimmed)
  if (!httpsUrl) {
    return {
      kind: 'invalid',
      embedSrc: null,
      shareUrl: null,
      lat: null,
      lng: null,
      zoom: null,
    }
  }

  let u: URL
  try {
    u = new URL(httpsUrl)
  } catch {
    return {
      kind: 'invalid',
      embedSrc: null,
      shareUrl: null,
      lat: null,
      lng: null,
      zoom: null,
    }
  }

  const host = u.hostname.toLowerCase()

  if (isShortMapsHost(host)) {
    return {
      kind: 'short-url',
      embedSrc: null,
      shareUrl: u.toString(),
      lat: null,
      lng: null,
      zoom: null,
    }
  }

  if (!isGoogleMapsHost(host)) {
    return {
      kind: 'invalid',
      embedSrc: null,
      shareUrl: null,
      lat: null,
      lng: null,
      zoom: null,
    }
  }

  // Plain embed URL (no iframe wrapper)
  if (u.pathname.includes('/maps/embed') || u.pathname === '/embed') {
    const src = u.toString()
    return {
      kind: 'iframe',
      embedSrc: src,
      shareUrl: src,
      lat: null,
      lng: null,
      zoom: null,
    }
  }

  const full = u.toString()
  const coords = parseAtCoordsFromUrlString(full)
  if (coords) {
    const embedSrc = buildEmbedUrlFromCoords(coords.lat, coords.lng, coords.zoom)
    return {
      kind: 'long-url',
      embedSrc,
      shareUrl: full,
      lat: coords.lat,
      lng: coords.lng,
      zoom: coords.zoom,
    }
  }

  // Long Google Maps URL without @lat,lng,z — still usable as search/share; embed via ?q=
  const q =
    u.searchParams.get('q') ||
    u.searchParams.get('query') ||
    (() => {
      const place = u.pathname.match(/\/place\/([^/]+)/)
      return place ? decodeURIComponent(place[1].replace(/\+/g, ' ')) : ''
    })()

  if (q) {
    const embed = new URL('https://www.google.com/maps')
    embed.searchParams.set('q', q)
    embed.searchParams.set('output', 'embed')
    embed.searchParams.set('hl', 'pt-BR')
    return {
      kind: 'long-url-no-coords',
      embedSrc: embed.toString(),
      shareUrl: full,
      lat: null,
      lng: null,
      zoom: null,
    }
  }

  return {
    kind: 'invalid',
    embedSrc: null,
    shareUrl: null,
    lat: null,
    lng: null,
    zoom: null,
  }
}

const EMBED_CENTER_RE = /!1d-?\d+(?:\.\d+)?!2d(-?\d+(?:\.\d+)?)!3d(-?\d+(?:\.\d+)?)/

/** Estabelecimento do embed (`!1s0x…:0xCID`). O segundo hex é o cadastro do lugar, não a câmera. */
const EMBED_PLACE_CID_RE = /!1s0x[0-9a-f]+(?:%3A|:)(0x[0-9a-f]+)/i

export function extractGoogleMapsEmbedPlaceCid(raw: string): string | null {
  const match = raw.match(EMBED_PLACE_CID_RE)
  if (!match) return null
  try {
    const cid = BigInt(match[1])
    if (cid <= BigInt(0)) return null
    return cid.toString(10)
  } catch {
    return null
  }
}

/** Centro da câmera do embed (`!2d` lng, `!3d` lat). Não é o pino do estabelecimento. */
export function extractGoogleMapsEmbedPin(raw: string): { lat: number; lng: number } | null {
  const match = raw.match(EMBED_CENTER_RE)
  if (!match) return null
  const lng = Number.parseFloat(match[1])
  const lat = Number.parseFloat(match[2])
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null
  return { lat, lng }
}

/** Embed configurado pelo proprietário (iframe ou link longo), não gerado só por coordenadas. */
export function hasConfiguredGoogleMapsEmbed(raw: string | null | undefined): boolean {
  const trimmed = raw?.trim()
  if (!trimmed) return false
  const parsed = parseGoogleMapsInput(trimmed)
  return (
    parsed.kind === 'iframe' ||
    parsed.kind === 'long-url' ||
    parsed.kind === 'long-url-no-coords'
  )
}
