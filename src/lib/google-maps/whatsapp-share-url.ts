/**
 * Link abrível no WhatsApp somente a partir do Google Maps configurado na unidade.
 * Sem rede — short links (goo.gl) já vêm prontos do formulário quando o owner colou.
 *
 * Sem `google_maps_url`, não há link: latitude/longitude e o endereço digitado
 * não geram Maps, porque o geocode do texto cai no lugar errado.
 * Nunca envia iframe/embed nem URLs longas com tracking (utm/g_ep/data=!).
 * Prioridade: short link → estabelecimento do embed (cid) → pino do link → busca do próprio link.
 */

import {
  extractGoogleMapsEmbedPin,
  extractGoogleMapsEmbedPlaceCid,
  parseGoogleMapsInput,
} from '@/lib/google-maps/parse-url'

function coordDegreeStr(n: number): string {
  return String(Number(n.toFixed(8)))
}

function hasValidCoords(lat: number | null | undefined, lng: number | null | undefined): boolean {
  return (
    lat != null &&
    lng != null &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180
  )
}

/** Abre o estabelecimento do embed, não um pino solto na coordenada da câmera. */
export function buildWhatsAppMapsUrlFromCid(cid: string): string {
  return `https://www.google.com/maps?cid=${cid}`
}

/** Link de navegação estável a partir de lat/lng (abre no app/browser do Maps). */
export function buildWhatsAppMapsUrlFromCoords(lat: number, lng: number): string {
  const q = `${coordDegreeStr(lat)},${coordDegreeStr(lng)}`
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(q)}`
}

export function buildWhatsAppMapsUrlFromQuery(query: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query.trim())}`
}

function isEmbedOrIframeUrl(url: string): boolean {
  try {
    const u = new URL(url)
    if (u.pathname.includes('/maps/embed') || u.pathname === '/embed') return true
    if (u.searchParams.get('output') === 'embed') return true
    return false
  } catch {
    return true
  }
}

/**
 * Extrai texto de busca útil (q / place), inclusive de URLs embed
 * (o embed em si nunca vai para o chat — só o query limpo).
 */
function cleanSearchQueryFromMapsUrl(url: string): string | null {
  try {
    const u = new URL(url)
    const q = (u.searchParams.get('q') || u.searchParams.get('query') || '').trim()
    if (q) return q
    // /maps/embed?pb=… não tem q/place legível — sem query útil
    if (u.pathname.includes('/maps/embed') || u.pathname === '/embed') return null
    const place = u.pathname.match(/\/place\/([^/]+)/)
    if (!place?.[1]) return null
    return decodeURIComponent(place[1].replace(/\+/g, ' ')).trim() || null
  } catch {
    return null
  }
}

export type WhatsAppMapsShareInput = {
  googleMapsUrl?: string | null
  /** Ignorados na montagem do link. Mantidos para quem já passava o cadastro. */
  latitude?: number | null
  longitude?: number | null
}

/**
 * Só devolve link se a unidade tiver Google Maps configurado.
 * O pino sai desse link (incluindo embed). Coordenadas soltas do endereço não entram.
 */
export function resolveWhatsAppMapsShareUrl(opts: WhatsAppMapsShareInput): string | null {
  const raw = opts.googleMapsUrl?.trim()
  if (!raw) return null

  const parsed = parseGoogleMapsInput(raw)

  if (parsed.kind === 'short-url') {
    const share = parsed.shareUrl?.trim()
    if (share && !isEmbedOrIframeUrl(share)) return share
    return null
  }

  if (parsed.kind === 'long-url' && hasValidCoords(parsed.lat, parsed.lng)) {
    return buildWhatsAppMapsUrlFromCoords(parsed.lat, parsed.lng)
  }

  const configured = parsed.shareUrl || parsed.embedSrc || raw
  if (parsed.kind === 'iframe') {
    const cid = extractGoogleMapsEmbedPlaceCid(configured)
    if (cid) return buildWhatsAppMapsUrlFromCid(cid)
    const pin = extractGoogleMapsEmbedPin(configured)
    if (pin) return buildWhatsAppMapsUrlFromCoords(pin.lat, pin.lng)
    return null
  }

  if (parsed.kind === 'long-url' || parsed.kind === 'long-url-no-coords') {
    const pin = extractGoogleMapsEmbedPin(configured)
    if (pin) return buildWhatsAppMapsUrlFromCoords(pin.lat, pin.lng)
  }

  if (parsed.kind === 'long-url' || parsed.kind === 'long-url-no-coords') {
    const share = parsed.shareUrl?.trim()
    const query = share ? cleanSearchQueryFromMapsUrl(share) : null
    if (query) return buildWhatsAppMapsUrlFromQuery(query)
  }

  return null
}

/**
 * Para templates WhatsApp: endereço legível + link Maps quando ambos existem.
 * Só Maps ou só endereço quando o outro falta.
 */
export function resolveWhatsAppMapsOrAddress(
  opts: WhatsAppMapsShareInput & { addressFormatted?: string | null },
): string | null {
  const maps = resolveWhatsAppMapsShareUrl(opts)
  const addr = opts.addressFormatted?.trim() || null
  if (maps && addr) return `${addr}\n${maps}`
  if (maps) return maps
  return addr
}
