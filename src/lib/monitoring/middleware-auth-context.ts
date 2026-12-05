import type { MonitoringContext } from '@/lib/monitoring/types'

export type MiddlewareAuthSource = 'claims' | 'getUser' | 'none'

export type MiddlewareAuthBreakdown = {
  authSource: MiddlewareAuthSource | null
  authMs: number | null
  otherMs: number | null
  isServerAction: boolean
  skippedAuth: boolean
  hasUser: boolean
}

function asFiniteNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

/** Extrai campos de auth do proxy quando presentes no context do log. */
export function readMiddlewareAuthContext(
  context: MonitoringContext | null | undefined,
): MiddlewareAuthBreakdown | null {
  if (!context || typeof context !== 'object') return null

  const authSourceRaw = context.authSource
  const authSource: MiddlewareAuthSource | null =
    authSourceRaw === 'claims' || authSourceRaw === 'getUser' || authSourceRaw === 'none'
      ? authSourceRaw
      : null
  const authMs = asFiniteNumber(context.authMs)
  const otherMs = asFiniteNumber(context.otherMs)
  const hasAuthFields =
    authSource != null ||
    authMs != null ||
    otherMs != null ||
    context.scope === 'middleware' ||
    typeof context.isServerAction === 'boolean' ||
    typeof context.skippedAuth === 'boolean'

  if (!hasAuthFields) return null

  return {
    authSource,
    authMs,
    otherMs,
    isServerAction: context.isServerAction === true,
    skippedAuth: context.skippedAuth === true,
    hasUser: context.hasUser === true,
  }
}

/** Rótulo curto para coluna da tabela (ex.: `claims 12ms`). */
export function formatMiddlewareAuthLabel(
  auth: MiddlewareAuthBreakdown | null,
): string | null {
  if (!auth) return null
  if (auth.skippedAuth) return 'skip'
  const source = auth.authSource ?? '—'
  if (auth.authMs != null) return `${source} ${Math.round(auth.authMs)}ms`
  if (auth.authSource) return source
  return null
}

export function percentileSorted(sortedAsc: number[], p: number): number {
  if (!sortedAsc.length) return 0
  const idx = Math.min(
    sortedAsc.length - 1,
    Math.max(0, Math.floor((p / 100) * (sortedAsc.length - 1))),
  )
  return sortedAsc[idx] ?? 0
}
