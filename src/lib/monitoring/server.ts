import 'server-only'

import { randomUUID } from 'node:crypto'
import { hostname } from 'node:os'

import { createAdminClient } from '@/lib/db-client/admin'
import {
  DEFAULT_RETENTION_DAYS,
  MONITORING_LEVEL_LABELS,
  MONITORING_TYPE_LABELS,
  type MonitoringContext,
  type MonitoringDigest,
  type MonitoringLevel,
  type MonitoringLogEntry,
  type MonitoringType,
} from '@/lib/monitoring/types'
import { isServerSlowPathType, SLOW_TYPES } from '@/lib/monitoring/thresholds'
import {
  percentileSorted,
  readMiddlewareAuthContext,
} from '@/lib/monitoring/middleware-auth-context'

export type MonitorInput = {
  level: MonitoringLevel
  type: MonitoringType
  message: string
  summary?: string
  stack?: string | null
  correlationId?: string | null
  sessionId?: string | null
  userId?: string | null
  actorEmail?: string | null
  path?: string | null
  method?: string | null
  statusCode?: number | null
  durationMs?: number | null
  userAgent?: string | null
  deviceType?: string | null
  screenSize?: string | null
  connectionType?: string | null
  context?: MonitoringContext
}

const SENSITIVE_KEYS = /password|senha|token|secret|hash|authorization/i

export function createCorrelationId(): string {
  return randomUUID()
}

export function getServerInstance(): string {
  return `${hostname()}:${process.pid}`
}

export function parseDeviceType(userAgent: string | null | undefined): string | null {
  if (!userAgent) return null
  const ua = userAgent.toLowerCase()
  if (/mobile|android|iphone|ipod|blackberry|iemobile|opera mini/i.test(ua)) {
    if (/ipad|tablet/i.test(ua)) return 'tablet'
    return 'mobile'
  }
  if (/ipad|tablet/i.test(ua)) return 'tablet'
  return 'desktop'
}

function enrichContext(input: MonitorInput): MonitoringContext {
  return {
    serverInstance: getServerInstance(),
    memoryMb: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
    nodeEnv: process.env.NODE_ENV ?? 'development',
    ...input.context,
  }
}

function sanitizeContext(context: MonitoringContext | undefined): MonitoringContext {
  if (!context) return {}
  const out: MonitoringContext = {}
  for (const [key, value] of Object.entries(context)) {
    if (SENSITIVE_KEYS.test(key)) {
      out[key] = '[redacted]'
      continue
    }
    if (typeof value === 'string' && value.length > 2000) {
      out[key] = `${value.slice(0, 2000)}…`
      continue
    }
    out[key] = value
  }
  return out
}

function mapRow(row: Record<string, unknown>): MonitoringLogEntry {
  return {
    id: row.id as number,
    level: row.level as MonitoringLevel,
    type: row.type as MonitoringType,
    message: row.message as string,
    summary: (row.summary as string | null) ?? null,
    stack: (row.stack as string | null) ?? null,
    correlation_id: (row.correlation_id as string | null) ?? null,
    session_id: (row.session_id as string | null) ?? null,
    user_id: (row.user_id as string | null) ?? null,
    actor_email: (row.actor_email as string | null) ?? null,
    path: (row.path as string | null) ?? null,
    method: (row.method as string | null) ?? null,
    status_code: (row.status_code as number | null) ?? null,
    duration_ms: (row.duration_ms as number | null) ?? null,
    user_agent: (row.user_agent as string | null) ?? null,
    device_type: (row.device_type as string | null) ?? null,
    screen_size: (row.screen_size as string | null) ?? null,
    connection_type: (row.connection_type as string | null) ?? null,
    context: (row.context as MonitoringContext | null) ?? null,
    created_at: row.created_at as string,
  }
}

/** Não interrompe a operação principal se o log falhar. */
export async function logMonitorSafe(input: MonitorInput): Promise<void> {
  try {
    const supabase = createAdminClient()
    const summary = (input.summary ?? input.message).slice(0, 500)

    await supabase.from('platform_monitoring_logs').insert({
      level: input.level,
      type: input.type,
      message: input.message.slice(0, 1000),
      summary,
      stack: input.stack ?? null,
      correlation_id: input.correlationId ?? null,
      session_id: input.sessionId ?? null,
      user_id: input.userId ?? null,
      actor_email: input.actorEmail ?? null,
      path: input.path?.slice(0, 500) ?? null,
      method: input.method ?? null,
      status_code: input.statusCode ?? null,
      duration_ms: input.durationMs ?? null,
      user_agent: input.userAgent?.slice(0, 500) ?? null,
      device_type: input.deviceType ?? null,
      screen_size: input.screenSize ?? null,
      connection_type: input.connectionType ?? null,
      context: sanitizeContext(enrichContext(input)),
    })
  } catch (err) {
    console.error('[monitoring] falha ao registrar log:', err)
  }
}

export async function fetchMonitoringLogs(opts: {
  page: number
  perPage: number
  from?: Date
  to?: Date
  level?: string
  type?: string
  slowOnly?: boolean
  q?: string
  correlationId?: string
  sessionId?: string
}): Promise<{ entries: MonitoringLogEntry[]; total: number }> {
  const supabase = createAdminClient()
  const { page, perPage, from, to, level, type, slowOnly, q, correlationId, sessionId } = opts

  let query = supabase
    .from('platform_monitoring_logs')
    .select('*', { count: 'exact' })
    .order('created_at', { ascending: false })

  if (from) query = query.gte('created_at', from.toISOString())
  if (to) query = query.lte('created_at', to.toISOString())
  if (level) query = query.eq('level', level)
  if (slowOnly) {
    query = query.in('type', [...SLOW_TYPES])
  } else if (type) {
    query = query.eq('type', type)
  }
  if (correlationId) query = query.eq('correlation_id', correlationId)
  if (sessionId) query = query.eq('session_id', sessionId)

  const search = q?.trim()
  if (search) {
    query = query.or(
      [
        `message.ilike.%${search}%`,
        `summary.ilike.%${search}%`,
        `path.ilike.%${search}%`,
        `actor_email.ilike.%${search}%`,
        `correlation_id.ilike.%${search}%`,
        `session_id.ilike.%${search}%`,
      ].join(','),
    )
  }

  const fromIdx = (page - 1) * perPage
  const toIdx = fromIdx + perPage - 1
  const { data, count, error } = await query.range(fromIdx, toIdx)

  if (error) {
    console.error('[fetchMonitoringLogs]', error.message)
    return { entries: [], total: 0 }
  }

  return {
    entries: (data ?? []).map((row) => mapRow(row as Record<string, unknown>)),
    total: count ?? 0,
  }
}

export type MonitoringLogsExportResult = {
  entries: MonitoringLogEntry[]
  total: number
  truncated: boolean
}

/** Exportação admin — até LOG_EXPORT_MAX_ROWS, respeitando os mesmos filtros da listagem. */
export async function fetchMonitoringLogsExport(
  opts: Omit<Parameters<typeof fetchMonitoringLogs>[0], 'page' | 'perPage'>,
  limits: { pageSize: number; maxRows: number },
): Promise<MonitoringLogsExportResult> {
  const all: MonitoringLogEntry[] = []
  let page = 1
  let total = 0

  while (all.length < limits.maxRows) {
    const batch = await fetchMonitoringLogs({
      ...opts,
      page,
      perPage: limits.pageSize,
    })
    total = batch.total
    if (batch.entries.length === 0) break
    all.push(...batch.entries)
    if (all.length >= total) break
    page++
  }

  const truncated = total > all.length
  return {
    entries: all.slice(0, limits.maxRows),
    total,
    truncated,
  }
}

export async function fetchMonitoringDigest(from: Date, to: Date): Promise<MonitoringDigest> {
  const emptyAuthBreakdown = {
    total: 0,
    bySource: [] as { source: string; count: number }[],
    authMsP50: null as number | null,
    authMsP95: null as number | null,
    serverActionCount: 0,
  }

  const supabase = createAdminClient()
  const { data, error } = await supabase
    .from('platform_monitoring_logs')
    .select('level, type, path, message, created_at, duration_ms, context')
    .gte('created_at', from.toISOString())
    .lte('created_at', to.toISOString())
    .order('created_at', { ascending: false })
    .limit(10_000)

  if (error || !data) {
    return {
      from: from.toISOString(),
      to: to.toISOString(),
      total: 0,
      byLevel: {},
      byType: {},
      clientErrors: 0,
      serverErrors: 0,
      slowEvents: 0,
      topPaths: [],
      topMessages: [],
      topSlowPaths: [],
      authBreakdown: emptyAuthBreakdown,
    }
  }

  const byLevel: Record<string, number> = {}
  const byType: Record<string, number> = {}
  const pathCounts = new Map<string, number>()
  const messageCounts = new Map<string, number>()
  const slowDurationsByPath = new Map<string, number[]>()
  const authSourceCounts = new Map<string, number>()
  const authMsValues: number[] = []
  let authMiddlewareTotal = 0
  let serverActionCount = 0
  let clientErrors = 0
  let serverErrors = 0
  let slowEvents = 0

  for (const row of data) {
    byLevel[row.level] = (byLevel[row.level] ?? 0) + 1
    byType[row.type] = (byType[row.type] ?? 0) + 1
    if (row.type === 'client_error') clientErrors++
    if (row.type === 'server_error') serverErrors++
    if ((SLOW_TYPES as readonly string[]).includes(row.type)) {
      slowEvents++
      // topSlowPaths: só latência de servidor (action/query). Web Vitals (aba em
      // background) inflavam p95 com valores de horas e enganavam o digest.
      if (isServerSlowPathType(row.type) && row.path && row.duration_ms != null) {
        const list = slowDurationsByPath.get(row.path) ?? []
        list.push(row.duration_ms)
        slowDurationsByPath.set(row.path, list)
      }
    }
    if (row.path) pathCounts.set(row.path, (pathCounts.get(row.path) ?? 0) + 1)
    messageCounts.set(row.message, (messageCounts.get(row.message) ?? 0) + 1)

    if (row.type === 'slow_request') {
      const ctx = (row.context ?? null) as MonitoringContext | null
      const auth = readMiddlewareAuthContext(ctx)
      const isMiddleware =
        ctx?.scope === 'middleware' ||
        String(row.message ?? '').startsWith('Middleware lento') ||
        (auth != null && (auth.authSource != null || auth.authMs != null))
      if (auth && isMiddleware) {
        authMiddlewareTotal++
        const sourceKey = auth.authSource ?? (auth.skippedAuth ? 'skip' : 'unknown')
        authSourceCounts.set(sourceKey, (authSourceCounts.get(sourceKey) ?? 0) + 1)
        if (auth.authMs != null) authMsValues.push(auth.authMs)
        if (auth.isServerAction) serverActionCount++
      } else if (!auth && isMiddleware) {
        authMiddlewareTotal++
        authSourceCounts.set('unknown', (authSourceCounts.get('unknown') ?? 0) + 1)
      }
    }
  }

  const topPaths = [...pathCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([path, count]) => ({ path, count }))

  const topMessages = [...messageCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([message, count]) => ({ message, count }))

  const topSlowPaths = [...slowDurationsByPath.entries()]
    .map(([path, durations]) => {
      const sorted = [...durations].sort((a, b) => a - b)
      const idx = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))
      return { path, count: sorted.length, p95Ms: sorted[idx] ?? 0 }
    })
    .sort((a, b) => b.p95Ms - a.p95Ms)
    .slice(0, 5)

  const authMsSorted = [...authMsValues].sort((a, b) => a - b)
  const bySource = [...authSourceCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([source, count]) => ({ source, count }))

  return {
    from: from.toISOString(),
    to: to.toISOString(),
    total: data.length,
    byLevel,
    byType,
    clientErrors,
    serverErrors,
    slowEvents,
    topPaths,
    topMessages,
    topSlowPaths,
    authBreakdown: {
      total: authMiddlewareTotal,
      bySource,
      authMsP50: authMsSorted.length ? percentileSorted(authMsSorted, 50) : null,
      authMsP95: authMsSorted.length ? percentileSorted(authMsSorted, 95) : null,
      serverActionCount,
    },
  }
}

export async function fetchMonitoringErrorCount(from: Date = todayStart()): Promise<number> {
  const supabase = createAdminClient()
  const { count, error } = await supabase
    .from('platform_monitoring_logs')
    .select('id', { count: 'exact', head: true })
    .gte('created_at', from.toISOString())
    .in('level', ['error', 'fatal'])

  if (error) return 0
  return count ?? 0
}

export async function clearAllMonitoringLogs(): Promise<number> {
  const supabase = createAdminClient()
  const { count } = await supabase
    .from('platform_monitoring_logs')
    .select('id', { count: 'exact', head: true })

  const { error } = await supabase.from('platform_monitoring_logs').delete().neq('id', 0)
  if (error) throw new Error('Não foi possível apagar os logs.')
  return count ?? 0
}

export async function purgeOldMonitoringLogs(
  days = Number(process.env.MONITORING_RETENTION_DAYS) || DEFAULT_RETENTION_DAYS,
): Promise<number> {
  const supabase = createAdminClient()
  const cutoff = new Date()
  cutoff.setDate(cutoff.getDate() - days)

  const { count } = await supabase
    .from('platform_monitoring_logs')
    .select('id', { count: 'exact', head: true })
    .lt('created_at', cutoff.toISOString())

  const { error } = await supabase
    .from('platform_monitoring_logs')
    .delete()
    .lt('created_at', cutoff.toISOString())

  if (error) throw new Error('Não foi possível purgar logs antigos.')
  return count ?? 0
}

function todayStart(): Date {
  const d = new Date()
  d.setHours(0, 0, 0, 0)
  return d
}

export { MONITORING_LEVEL_LABELS, MONITORING_TYPE_LABELS }

export function parseMonitoringPeriod(period: string): { from: Date; to: Date } {
  const to = new Date()
  const from = new Date()
  if (period === '24h') {
    from.setHours(from.getHours() - 24)
  } else if (period === '7d') {
    from.setDate(from.getDate() - 7)
  } else {
    from.setHours(0, 0, 0, 0)
  }
  return { from, to }
}
