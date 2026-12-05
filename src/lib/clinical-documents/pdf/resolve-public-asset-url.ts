const LEGACY_SUPABASE_PUBLIC_MARKER = '/storage/v1/object/public/business-assets/'
const LOCAL_MEDIA_PREFIX = '/api/media/business-assets/'

function appPublicOrigin(): string {
  return (
    process.env.NEXT_PUBLIC_APP_URL?.replace(/\/$/, '') ||
    process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, '') ||
    ''
  )
}

function encodeObjectPath(objectPath: string): string {
  return objectPath.split('/').map(encodeURIComponent).join('/')
}

/**
 * Extrai o path do objeto em `business-assets` a partir de URL absoluta legada
 * (Supabase), path `/api/media/...` ou path relativo do bucket.
 */
export function extractBusinessAssetsObjectPath(
  url: string | null | undefined,
): string | null {
  const trimmed = url?.trim() ?? ''
  if (!trimmed) return null

  try {
    if (/^https?:\/\//i.test(trimmed)) {
      const u = new URL(trimmed)
      const legacyIdx = u.pathname.indexOf(LEGACY_SUPABASE_PUBLIC_MARKER)
      if (legacyIdx !== -1) {
        return decodeURIComponent(
          u.pathname.slice(legacyIdx + LEGACY_SUPABASE_PUBLIC_MARKER.length),
        )
      }
      const localIdx = u.pathname.indexOf(LOCAL_MEDIA_PREFIX)
      if (localIdx !== -1) {
        return decodeURIComponent(
          u.pathname.slice(localIdx + LOCAL_MEDIA_PREFIX.length),
        )
      }
      return null
    }
  } catch {
    return null
  }

  if (trimmed.startsWith(LOCAL_MEDIA_PREFIX)) {
    return decodeURIComponent(trimmed.slice(LOCAL_MEDIA_PREFIX.length).replace(/^\//, ''))
  }
  if (trimmed.startsWith(LEGACY_SUPABASE_PUBLIC_MARKER)) {
    return decodeURIComponent(
      trimmed.slice(LEGACY_SUPABASE_PUBLIC_MARKER.length).replace(/^\//, ''),
    )
  }
  if (trimmed.startsWith('business-assets/')) {
    return trimmed.slice('business-assets/'.length).replace(/^\//, '')
  }
  if (trimmed.startsWith('/api/media/business-assets/')) {
    return decodeURIComponent(
      trimmed.slice('/api/media/business-assets/'.length).replace(/^\//, ''),
    )
  }
  return null
}

/**
 * Garante URL utilizável no app/PDF para imagens de business-assets.
 * URLs legadas `*.supabase.co/.../business-assets/...` viram `/api/media/...`
 * (o arquivo já está no storage local do Coolify).
 */
export function resolvePublicAssetUrl(url: string | null | undefined): string {
  const trimmed = url?.trim() ?? ''
  if (!trimmed) return ''

  const objectPath = extractBusinessAssetsObjectPath(trimmed)
  if (objectPath) {
    const path = `${LOCAL_MEDIA_PREFIX}${encodeObjectPath(objectPath)}`
    const origin = appPublicOrigin()
    return origin ? `${origin}${path}` : path
  }

  // Absoluta fora do bucket (CDN externo etc.): mantém.
  if (/^https?:\/\//i.test(trimmed)) return trimmed

  return trimmed
}

/** Reescreve src de <img> no HTML persistido para URLs do `/api/media`. */
export function rewriteClinicalHtmlAssetUrls(html: string): string {
  if (!html.includes('<img')) return html

  return html.replace(
    /\bsrc=(["'])([^"']+)\1/gi,
    (_match, quote: string, src: string) => {
      const resolved = resolvePublicAssetUrl(src)
      return `src=${quote}${resolved}${quote}`
    },
  )
}
