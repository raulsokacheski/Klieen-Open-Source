import 'server-only'

import {
  fetchMonitoringDigest,
  fetchMonitoringLogsExport,
  parseMonitoringPeriod,
} from '@/lib/monitoring/server'
import type { MonitoringLogEntry } from '@/lib/monitoring/types'

import { redactMonitoringEntry } from './redact'

export const AI_LOG_SAMPLE_SIZE = 150

export type MonitoringFilters = {
  period?: string
  level?: string
  type?: string
  q?: string
  correlationId?: string
  sessionId?: string
  slow?: string
}

export type MonitoringAnalysisContext = {
  filters: MonitoringFilters
  from: string
  to: string
  digest: Awaited<ReturnType<typeof fetchMonitoringDigest>>
  entries: MonitoringLogEntry[]
  totalMatching: number
  truncated: boolean
}

export async function buildMonitoringAnalysisContext(
  filters: MonitoringFilters,
  includeStacks: boolean,
): Promise<MonitoringAnalysisContext> {
  const period = filters.period ?? 'today'
  const slowOnly = filters.slow === '1'
  const { from, to } = parseMonitoringPeriod(period)

  const [digest, exportResult] = await Promise.all([
    fetchMonitoringDigest(from, to),
    fetchMonitoringLogsExport(
      {
        from,
        to,
        level: filters.level || undefined,
        type: filters.type || undefined,
        slowOnly,
        q: filters.q || undefined,
        correlationId: filters.correlationId || undefined,
        sessionId: filters.sessionId || undefined,
      },
      { pageSize: AI_LOG_SAMPLE_SIZE, maxRows: AI_LOG_SAMPLE_SIZE },
    ),
  ])

  const entries = exportResult.entries.map(
    (e) =>
      redactMonitoringEntry(
        e as unknown as Record<string, unknown>,
        includeStacks,
      ) as MonitoringLogEntry,
  )

  return {
    filters,
    from: from.toISOString(),
    to: to.toISOString(),
    digest,
    entries,
    totalMatching: exportResult.total,
    truncated: exportResult.truncated || exportResult.total > entries.length,
  }
}
