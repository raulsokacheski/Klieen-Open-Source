import 'server-only'

import { createAdminClient } from '@/lib/db-client/admin'
import {
  DEFAULT_SECURITY_RETENTION_DAYS,
  RATE_SPIKE_THRESHOLD,
  RATE_SPIKE_WINDOW_MS,
  SECURITY_POSTURE_LABELS,
  type SecurityDigest,
  type SecurityLogEntry,
  type SecurityLogInput,
  type SecurityPosture,
  type SecurityReason,
  type SecurityThreatLevel,
} from '@/lib/security/types'
import { isMeaningfulSecurityAlert, isRateSpikeCandidate, RATE_SPIKE_REASONS } from '@/lib/security/utils'

function mapRow(row: Record<string, unknown>): SecurityLogEntry {
  return {
    id: row.id as number,
    category: row.category as SecurityLogEntry['category'],
    reason: row.reason as SecurityReason,
    threat_level: row.threat_level as SecurityThreatLevel,
    ip: (row.ip as string | null) ?? null,
    path: row.path as string,
    method: row.method as string,
    status_code: row.status_code as number,
    duration_ms: row.duration_ms as number,
    user_agent: (row.user_agent as string | null) ?? null,
    correlation_id: (row.correlation_id as string | null) ?? null,
    context: (row.context as Record<string, unknown> | null) ?? null,
    created_at: row.created_at as string,
  }
}

function computePosture(stats: {
  meaningfulAlertCount: number
  warnCount: number
  wpProbeCount: number
  topSuspiciousIpMax: number
}): SecurityPosture {
  if (
    stats.meaningfulAlertCount >= 5 ||
    stats.topSuspiciousIpMax >= 100 ||
    stats.wpProbeCount >= 50
  ) {
    return 'attack'
  }
  if (
    stats.warnCount >= 15 ||
    stats.meaningfulAlertCount >= 1 ||
    stats.topSuspiciousIpMax >= RATE_SPIKE_THRESHOLD
  ) {
    return 'elevated'
  }
  return 'normal'
}

export async function logSecurityTrafficSafe(input: SecurityLogInput): Promise<void> {
  try {
    const supabase = createAdminClient()
    let { category, reason, threatLevel } = input
    const ip = input.ip ?? null
    const originalReason = reason

    if (ip && isRateSpikeCandidate(category, reason)) {
      const since = new Date(Date.now() - RATE_SPIKE_WINDOW_MS).toISOString()
      const spikeFilter = RATE_SPIKE_REASONS.map((r) => `reason.eq.${r}`).join(',')
      const { count } = await supabase
        .from('platform_security_logs')
        .select('id', { count: 'exact', head: true })
        .eq('ip', ip)
        .gte('created_at', since)
        .or(`category.eq.bot,${spikeFilter}`)

      if ((count ?? 0) + 1 >= RATE_SPIKE_THRESHOLD) {
        threatLevel = 'alert'
        reason = 'rate_spike'
      }
    }

    await supabase.from('platform_security_logs').insert({
      category,
      reason,
      threat_level: threatLevel,
      ip,
      path: input.path.slice(0, 500),
      method: input.method,
      status_code: input.statusCode,
      duration_ms: input.durationMs ?? 0,
      user_agent: input.userAgent?.slice(0, 500) ?? null,
      correlation_id: input.correlationId ?? null,
      context: {
        nodeEnv: process.env.NODE_ENV ?? 'development',
        originalReason: originalReason !== reason ? originalReason : undefined,
        ...input.context,
      },
    })
  } catch (err) {
    console.error('[security-log] falha ao registrar tráfego:', err)
  }
}

export async function fetchSecurityLogs(opts: {
  page: number
  perPage: number
  from?: Date
  to?: Date
  category?: string
  threatLevel?: string
  reason?: string
  ip?: string
  q?: string
}): Promise<{ entries: SecurityLogEntry[]; total: number }> {
  const supabase = createAdminClient()
  const { page, perPage, from, to, category, threatLevel, reason, ip, q } = opts

  let query = supabase
    .from('platform_security_logs')
    .select('*', { count: 'exact' })
    .order('created_at', { ascending: false })

  if (from) query = query.gte('created_at', from.toISOString())
  if (to) query = query.lte('created_at', to.toISOString())
  if (category) query = query.eq('category', category)
  if (threatLevel) query = query.eq('threat_level', threatLevel)
  if (reason) query = query.eq('reason', reason)
  if (ip?.trim()) query = query.ilike('ip', `%${ip.trim()}%`)

  const search = q?.trim()
  if (search) {
    query = query.or(
      [
        `path.ilike.%${search}%`,
        `ip.ilike.%${search}%`,
        `user_agent.ilike.%${search}%`,
        `correlation_id.ilike.%${search}%`,
      ].join(','),
    )
  }

  const fromIdx = (page - 1) * perPage
  const toIdx = fromIdx + perPage - 1
  const { data, count, error } = await query.range(fromIdx, toIdx)

  if (error) {
    console.error('[fetchSecurityLogs]', error.message)
    return { entries: [], total: 0 }
  }

  return {
    entries: (data ?? []).map((row) => mapRow(row as Record<string, unknown>)),
    total: count ?? 0,
  }
}

export type SecurityLogsExportResult = {
  entries: SecurityLogEntry[]
  total: number
  truncated: boolean
}

/** Exportação admin — até LOG_EXPORT_MAX_ROWS, respeitando os mesmos filtros da listagem. */
export async function fetchSecurityLogsExport(
  opts: Omit<Parameters<typeof fetchSecurityLogs>[0], 'page' | 'perPage'>,
  limits: { pageSize: number; maxRows: number },
): Promise<SecurityLogsExportResult> {
  const all: SecurityLogEntry[] = []
  let page = 1
  let total = 0

  while (all.length < limits.maxRows) {
    const batch = await fetchSecurityLogs({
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

export async function fetchSecurityDigest(from: Date, to: Date): Promise<SecurityDigest> {
  const supabase = createAdminClient()
  const { data, error } = await supabase
    .from('platform_security_logs')
    .select('*')
    .gte('created_at', from.toISOString())
    .lte('created_at', to.toISOString())
    .order('created_at', { ascending: false })
    .limit(20_000)

  if (error || !data) {
    return emptyDigest(from, to)
  }

  let botCount = 0
  let apiCount = 0
  let warnCount = 0
  let alertCount = 0
  let meaningfulAlertCount = 0
  let wpProbeCount = 0
  let apiAuthFailCount = 0

  const ipStats = new Map<string, { count: number; alertCount: number; suspiciousCount: number }>()
  const pathCounts = new Map<string, number>()
  const reasonCounts = new Map<string, number>()
  const recentAlerts: SecurityLogEntry[] = []

  for (const row of data) {
    const entry = mapRow(row as Record<string, unknown>)
    const context = entry.context
    const meaningful =
      entry.threat_level === 'alert' &&
      isMeaningfulSecurityAlert(entry.reason, context)

    if (entry.category === 'bot') botCount++
    if (entry.category === 'api') apiCount++
    if (entry.threat_level === 'warn') warnCount++
    if (entry.threat_level === 'alert') {
      alertCount++
      if (meaningful) meaningfulAlertCount++
      if (meaningful && recentAlerts.length < 10) recentAlerts.push(entry)
    }
    if (entry.reason === 'wp_probe') wpProbeCount++
    if (entry.reason === 'api_auth_fail') apiAuthFailCount++

    if (entry.ip) {
      const cur = ipStats.get(entry.ip) ?? { count: 0, alertCount: 0, suspiciousCount: 0 }
      cur.count++
      if (entry.threat_level === 'alert') cur.alertCount++
      if (entry.category === 'bot' || entry.reason !== 'api_call') cur.suspiciousCount++
      ipStats.set(entry.ip, cur)
    }

    pathCounts.set(entry.path, (pathCounts.get(entry.path) ?? 0) + 1)
    reasonCounts.set(entry.reason, (reasonCounts.get(entry.reason) ?? 0) + 1)
  }

  const topIps = [...ipStats.entries()]
    .sort((a, b) => b[1].suspiciousCount - a[1].suspiciousCount)
    .slice(0, 10)
    .map(([ipAddr, stats]) => ({
      ip: ipAddr,
      count: stats.count,
      alertCount: stats.alertCount,
    }))

  const topPaths = [...pathCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([path, count]) => ({ path, count }))

  const topReasons = [...reasonCounts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .map(([reasonKey, count]) => ({ reason: reasonKey, count }))

  const topSuspiciousIpMax = [...ipStats.values()].reduce(
    (max, stats) => Math.max(max, stats.suspiciousCount),
    0,
  )

  const posture = computePosture({
    meaningfulAlertCount,
    warnCount,
    wpProbeCount,
    topSuspiciousIpMax,
  })

  return {
    from: from.toISOString(),
    to: to.toISOString(),
    total: data.length,
    botCount,
    apiCount,
    warnCount,
    alertCount,
    meaningfulAlertCount,
    wpProbeCount,
    apiAuthFailCount,
    posture,
    topIps,
    topPaths,
    topReasons,
    recentAlerts,
  }
}

function emptyDigest(from: Date, to: Date): SecurityDigest {
  return {
    from: from.toISOString(),
    to: to.toISOString(),
    total: 0,
    botCount: 0,
    apiCount: 0,
    warnCount: 0,
    alertCount: 0,
    meaningfulAlertCount: 0,
    wpProbeCount: 0,
    apiAuthFailCount: 0,
    posture: 'normal',
    topIps: [],
    topPaths: [],
    topReasons: [],
    recentAlerts: [],
  }
}

export async function clearAllSecurityLogs(): Promise<number> {
  const supabase = createAdminClient()
  const { count } = await supabase
    .from('platform_security_logs')
    .select('id', { count: 'exact', head: true })

  const { error } = await supabase.from('platform_security_logs').delete().neq('id', 0)
  if (error) throw new Error('Não foi possível apagar os logs de segurança.')
  return count ?? 0
}

export async function purgeOldSecurityLogs(
  days = Number(process.env.SECURITY_LOG_RETENTION_DAYS) || DEFAULT_SECURITY_RETENTION_DAYS,
): Promise<number> {
  const supabase = createAdminClient()
  const cutoff = new Date()
  cutoff.setDate(cutoff.getDate() - days)

  const { count } = await supabase
    .from('platform_security_logs')
    .select('id', { count: 'exact', head: true })
    .lt('created_at', cutoff.toISOString())

  const { error } = await supabase
    .from('platform_security_logs')
    .delete()
    .lt('created_at', cutoff.toISOString())

  if (error) throw new Error('Não foi possível purgar logs antigos.')
  return count ?? 0
}

export function parseSecurityPeriod(period: string): { from: Date; to: Date } {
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

export { SECURITY_POSTURE_LABELS }
