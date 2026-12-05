import { parsePublicHttpsOrigin, resolvePublicSiteOrigin } from '@/lib/site-url'

function isLocalHostHost(host: string): boolean {
  const hostname = host.split(':')[0]?.trim().toLowerCase() ?? ''
  return hostname === 'localhost' || hostname === '127.0.0.1'
}

function originFromEnvUrl(raw: string | undefined): string | null {
  const https = parsePublicHttpsOrigin(raw)
  if (https) return https

  if (!raw?.trim()) return null
  try {
    const url = new URL(raw.trim().replace(/\/$/, ''))
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
    if (isLocalHostHost(url.host)) return null
    return url.origin
  } catch {
    return null
  }
}

/**
 * Origem pública para redirects absolutos (Route Handlers atrás de proxy/Docker).
 * Evita Location: https://localhost:3000/... quando NEXT_PUBLIC_APP_URL aponta para produção.
 */
/**
 * Origem pública para redirects de auth / route handlers (não usa Asaas).
 * Em localhost/LAN (Capacitor local), cai no origin do request quando env não está setada
 * para HTTPS pública — necessário para PKCE cookie no mesmo host da WebView.
 */
export function resolveRequestPublicOrigin(request: Request): string {
  const fromApp = originFromEnvUrl(process.env.NEXT_PUBLIC_APP_URL)
  if (fromApp) return fromApp

  const fromSite = originFromEnvUrl(process.env.NEXT_PUBLIC_SITE_URL)
  if (fromSite) return fromSite

  const fromCoolify = parsePublicHttpsOrigin(process.env.COOLIFY_URL)
  if (fromCoolify) return fromCoolify

  const fromCoolifyFqdn = parsePublicHttpsOrigin(process.env.COOLIFY_FQDN)
  if (fromCoolifyFqdn) return fromCoolifyFqdn

  const forwardedHost = request.headers.get('x-forwarded-host')?.split(',')[0]?.trim()
  const forwardedProto =
    request.headers.get('x-forwarded-proto')?.split(',')[0]?.trim() ?? 'https'
  if (forwardedHost && !isLocalHostHost(forwardedHost)) {
    return `${forwardedProto}://${forwardedHost}`
  }

  const host = request.headers.get('host')?.split(',')[0]?.trim()
  if (host && !isLocalHostHost(host)) {
    return `${forwardedProto}://${host}`
  }

  const fallback = resolvePublicSiteOrigin()
  if (fallback !== 'http://localhost:3000') return fallback

  try {
    return new URL(request.url).origin
  } catch {
    return fallback
  }
}

export function publicUrlForPath(request: Request, path: string): URL {
  const base = resolveRequestPublicOrigin(request)
  return new URL(path.startsWith('/') ? path : `/${path}`, base)
}
