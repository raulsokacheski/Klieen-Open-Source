/** Prefixos que exigem gate MFA no middleware. */
export const MFA_PROTECTED_PREFIXES = [
  '/home',
  '/p/dashboard',
  '/p/atendimento',
  '/b/dashboard',
  '/settings',
  '/admin',
  '/client',
  '/login',
  '/register',
  '/forgot-password',
] as const

export function pathnameNeedsMfaGate(pathname: string): boolean {
  if (pathname === '/login/mfa') return true
  return MFA_PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  )
}

const PUBLIC_FAST_PATH_PREFIXES = [
  '/api/webhooks',
  '/api/internal/cron',
  '/api/monitoring/ingest',
  '/api/app-version',
  '/api/app',
  '/api/locations',
  '/app',
  '/politica-de-cookies',
  '/planos',
  '/assinar',
  '/auth/callback',
  '/invite',
  '/confirm-link',
] as const

/**
 * Paths que nunca precisam de getUser no middleware,
 * mesmo com cookie de sessão (beacons / poll / assets de marca).
 * Match exato — evita ampliar bypass a subpaths acidentais.
 */
const SESSIONLESS_API_PATHS = new Set([
  '/api/monitoring/ingest',
  '/api/app-version',
  '/icon',
  '/apple-icon',
  '/opengraph-image',
])

/** Bypass de sessão no proxy (independente de cookie Auth). */
export function isSessionlessApiPath(pathname: string): boolean {
  return SESSIONLESS_API_PATHS.has(pathname)
}

/** Slug público ou página de agendamento sem sessão Supabase. */
export function isPublicAnonymousPath(pathname: string): boolean {
  if (pathname === '/') return true
  if (PUBLIC_FAST_PATH_PREFIXES.some((p) => pathname.startsWith(p))) return true
  if (/^\/[^/]+\/(schedule|confirm)(\/|$)/.test(pathname)) return true
  if (/^\/[^/]+$/.test(pathname) && !pathname.startsWith('/p/') && !pathname.startsWith('/b/')) {
    return true
  }
  return false
}

export function hasSupabaseAuthCookie(
  cookies: { getAll: () => { name: string }[] },
): boolean {
  return cookies.getAll().some(
    (c) => c.name.startsWith('sb-') && c.name.includes('auth-token'),
  )
}
