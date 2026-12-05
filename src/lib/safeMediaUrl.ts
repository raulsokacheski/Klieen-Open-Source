/**
 * Validação de URLs de mídia para LP (servidor e compartilhável com cliente só leitura).
 * Apenas https, tamanho limitado, sem javascript/data.
 *
 * Política (defesa em profundidade com RLS + validação nas actions):
 * - Imagens raster: https + hosts confiáveis ou extensão conhecida (mesmo domínio não é “confiável” por si só).
 * - SVG: somente objeto público Supabase — SVG externo pode carregar payloads indesejados e amplifica risco.
 * - Vídeo: YouTube (embed controlado) ou arquivo só no bucket Supabase.
 */

const MAX_LEN = 2048

/** Raster; SVG é tratado à parte (restrição mais forte). */
const RASTER_IMAGE_EXT = /\.(jpe?g|png|webp|gif)(\?|#|$)/i

const VIDEO_EXT = /\.(mp4|webm|mov)(\?|#|$)/i

function baseParse(raw: string): URL | null {
  const trimmed = raw.trim()
  if (!trimmed || trimmed.length > MAX_LEN) return null
  try {
    const u = new URL(trimmed)
    if (u.protocol !== 'https:') return null
    const host = u.hostname.toLowerCase()
    if (
      host === 'localhost' ||
      host.endsWith('.local') ||
      /^\d{1,3}(\.\d{1,3}){3}$/.test(host)
    ) {
      return null
    }
    return u
  } catch {
    return null
  }
}

export function isYoutubeVideoUrlString(raw: string): boolean {
  const u = baseParse(raw)
  if (!u) return false
  const h = u.hostname.replace(/^www\./, '').toLowerCase()
  if (h === 'youtu.be') {
    return u.pathname.length > 1 && !u.pathname.slice(1).includes('/')
  }
  if (h === 'youtube.com' || h === 'm.youtube.com') {
    if (u.pathname === '/watch' && u.searchParams.get('v')?.trim()) return true
    if (u.pathname.startsWith('/embed/') && u.pathname.length > '/embed/'.length) return true
    if (u.pathname.startsWith('/shorts/') && u.pathname.length > '/shorts/'.length) return true
  }
  return false
}

function isSupabasePublicObjectUrl(u: URL): boolean {
  return (
    u.hostname.endsWith('.supabase.co') &&
    u.pathname.includes('/storage/v1/object/public/')
  )
}

function looksLikeSvgUrl(u: URL): boolean {
  return /\.svg(\?|#|$)/i.test(u.pathname) || /\.svg(\?|#|$)/i.test(u.href)
}

function isTrustedRasterCdnHost(host: string): boolean {
  return (
    host === 'picsum.photos' ||
    host.endsWith('.picsum.photos') ||
    host === 'images.unsplash.com' ||
    host === 'plus.unsplash.com' ||
    host === 'imagedelivery.net'
  )
}

/**
 * Mesma regra usada nas server actions, para uso em Server/Client Components (defesa em profundidade).
 */
export function landingDisplayImageUrl(raw: string | null | undefined): string | null {
  if (raw == null || String(raw).trim() === '') return null
  const r = validateLandingImageUrl(String(raw).trim())
  return r.ok ? r.url : null
}

/** Imagem para galeria LP ou about_image_url (https + critério seguro). */
export function validateLandingImageUrl(
  raw: string,
): { ok: true; url: string } | { ok: false; error: string } {
  const u = baseParse(raw)
  if (!u) return { ok: false, error: 'URL da imagem inválida. Use https.' }

  if (looksLikeSvgUrl(u)) {
    if (isSupabasePublicObjectUrl(u)) {
      return { ok: true, url: u.toString() }
    }
    return {
      ok: false,
      error:
        'SVG só é permitido pelo armazenamento do sistema. Envie o arquivo na LP ou use PNG/WebP.',
    }
  }

  if (isSupabasePublicObjectUrl(u)) {
    return { ok: true, url: u.toString() }
  }

  const host = u.hostname.toLowerCase()
  if (isTrustedRasterCdnHost(host)) {
    return { ok: true, url: u.toString() }
  }

  if (RASTER_IMAGE_EXT.test(u.pathname) || RASTER_IMAGE_EXT.test(u.href)) {
    return { ok: true, url: u.toString() }
  }

  return {
    ok: false,
    error:
      'URL de imagem não permitida. Use link direto (.jpg, .png, .webp, .gif), Unsplash, Picsum, Cloudflare Images ou arquivo no armazenamento.',
  }
}

/**
 * Vídeo LP: só YouTube (watch/embed) ou arquivo no bucket público Supabase.
 * Bloqueia hotlink arbitrário de .mp4 (reduz rastreamento, swap de destino e superfície de abuso).
 */
export function validateLandingVideoUrl(
  raw: string,
): { ok: true; url: string } | { ok: false; error: string } {
  const trimmed = raw.trim()
  if (isYoutubeVideoUrlString(trimmed)) {
    return { ok: true, url: trimmed }
  }

  const u = baseParse(trimmed)
  if (!u) return { ok: false, error: 'URL do vídeo inválida. Use https ou um link do YouTube.' }

  if (isSupabasePublicObjectUrl(u)) {
    return { ok: true, url: u.toString() }
  }

  const looksLikeVideoFile = VIDEO_EXT.test(u.pathname) || VIDEO_EXT.test(u.href)
  if (looksLikeVideoFile) {
    return {
      ok: false,
      error:
        'Vídeo em arquivo só pode ser hospedado no armazenamento do sistema ou usar um link do YouTube.',
    }
  }

  return {
    ok: false,
    error:
      'URL do vídeo não permitida. Use YouTube ou envie .mp4 / .webm / .mov pelo painel (armazenamento).',
  }
}

/** Para `<video src>` no cliente: só exibir se passar na mesma validação do servidor. */
export function landingDisplayVideoUrl(raw: string | null | undefined): string | null {
  if (raw == null || String(raw).trim() === '') return null
  const r = validateLandingVideoUrl(String(raw).trim())
  return r.ok ? r.url : null
}
