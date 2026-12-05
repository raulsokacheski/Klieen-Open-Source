import 'server-only'

import {
  fetchSecurityDigest,
  fetchSecurityLogsExport,
  parseSecurityPeriod,
} from '@/lib/security/server'
import type { SecurityLogEntry } from '@/lib/security/types'

import { redactSecurityEntry } from './redact'

export const AI_LOG_SAMPLE_SIZE = 150

export type SecurityFilters = {
  period?: string
  category?: string
  threatLevel?: string
  reason?: string
  ip?: string
  q?: string
}

export type SecurityAnalysisContext = {
  filters: SecurityFilters
  from: string
  to: string
  digest: Awaited<ReturnType<typeof fetchSecurityDigest>>
  entries: SecurityLogEntry[]
  totalMatching: number
  truncated: boolean
}

export async function buildSecurityAnalysisContext(
  filters: SecurityFilters,
): Promise<SecurityAnalysisContext> {
  const period = filters.period ?? 'today'
  const { from, to } = parseSecurityPeriod(period)

  const [digest, exportResult] = await Promise.all([
    fetchSecurityDigest(from, to),
    fetchSecurityLogsExport(
      {
        from,
        to,
        category: filters.category || undefined,
        threatLevel: filters.threatLevel || undefined,
        reason: filters.reason || undefined,
        ip: filters.ip || undefined,
        q: filters.q || undefined,
      },
      { pageSize: AI_LOG_SAMPLE_SIZE, maxRows: AI_LOG_SAMPLE_SIZE },
    ),
  ])

  const entries = exportResult.entries.map(
    (e) => redactSecurityEntry(e as unknown as Record<string, unknown>) as SecurityLogEntry,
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
