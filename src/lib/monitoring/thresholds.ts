function parsePositiveInt(envValue: string | undefined, fallback: number): number {
  if (!envValue) return fallback
  const n = Number.parseInt(envValue, 10)
  return Number.isFinite(n) && n > 0 ? n : fallback
}

/** Query Supabase acima deste valor gera log `slow_query`. */
export const SLOW_QUERY_MS = parsePositiveInt(process.env.MONITOR_SLOW_QUERY_MS, 500)

/** Request HTTP / middleware acima deste valor gera log `slow_request`. */
export const SLOW_REQUEST_MS = parsePositiveInt(process.env.MONITOR_SLOW_REQUEST_MS, 3000)

/** Middleware (proxy) acima deste valor gera log `slow_request`. */
export const SLOW_MIDDLEWARE_MS = parsePositiveInt(process.env.MONITOR_SLOW_MIDDLEWARE_MS, 500)

/** Navegação / page load percebido no cliente. */
export const SLOW_PAGE_MS = parsePositiveInt(process.env.MONITOR_SLOW_PAGE_MS, 4000)

/** Web Vitals — LCP acima deste valor gera warn. */
export const WEB_VITAL_LCP_MS = parsePositiveInt(process.env.MONITOR_WEB_VITAL_LCP_MS, 2500)

/** Web Vitals — INP acima deste valor gera warn. */
export const WEB_VITAL_INP_MS = parsePositiveInt(process.env.MONITOR_WEB_VITAL_INP_MS, 200)

/** Web Vitals — CLS acima deste valor gera warn. */
export const WEB_VITAL_CLS = Number.parseFloat(process.env.MONITOR_WEB_VITAL_CLS ?? '0.1') || 0.1

/**
 * LCP/INP acima disso costuma ser aba em background / sessão longa — não ingerir
 * (evita p95 de horas no digest).
 */
export const WEB_VITAL_OUTLIER_MS = parsePositiveInt(
  process.env.MONITOR_WEB_VITAL_OUTLIER_MS,
  60_000,
)

export const SLOW_TYPES = ['slow_request', 'slow_query', 'web_vital', 'page_load'] as const

/** Tipos usados em `topSlowPaths` (latência de servidor — exclui Web Vitals de aba em background). */
export const SERVER_SLOW_PATH_TYPES = ['slow_request', 'slow_query'] as const

export type SlowMonitoringType = (typeof SLOW_TYPES)[number]

export function isSlowType(type: string): type is SlowMonitoringType {
  return (SLOW_TYPES as readonly string[]).includes(type)
}

export function isServerSlowPathType(type: string): boolean {
  return (SERVER_SLOW_PATH_TYPES as readonly string[]).includes(type)
}

/** Timeout do SELECT da agenda / listagens de booking_requests (round-trip Supabase). */
export const BOOKING_LIST_FETCH_TIMEOUT_MS = parsePositiveInt(
  process.env.BOOKING_LIST_FETCH_TIMEOUT_MS,
  12_000,
)
