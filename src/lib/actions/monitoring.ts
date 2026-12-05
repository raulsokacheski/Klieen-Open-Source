'use server'

import { revalidatePath } from 'next/cache'

import { requireAdmin } from '@/lib/admin-auth'
import {
  clearAllMonitoringLogs,
  fetchMonitoringDigest,
  fetchMonitoringErrorCount,
  fetchMonitoringLogs,
  parseMonitoringPeriod,
} from '@/lib/monitoring/server'

export async function getAdminMonitoringLogs(opts: {
  page?: number
  period?: string
  level?: string
  type?: string
  slowOnly?: boolean
  q?: string
  correlationId?: string
  sessionId?: string
}) {
  await requireAdmin()

  const page = Math.max(1, opts.page ?? 1)
  const period = opts.period ?? 'today'
  const slowOnly = opts.slowOnly === true
  const { from, to } = parseMonitoringPeriod(period)

  const [logsResult, digest, errorsToday] = await Promise.all([
    fetchMonitoringLogs({
      page,
      perPage: 50,
      from,
      to,
      level: opts.level || undefined,
      type: opts.type || undefined,
      slowOnly,
      q: opts.q || undefined,
      correlationId: opts.correlationId || undefined,
      sessionId: opts.sessionId || undefined,
    }),
    fetchMonitoringDigest(from, to),
    fetchMonitoringErrorCount(),
  ])

  return {
    ...logsResult,
    digest,
    errorsToday,
    period,
    page,
    slowOnly,
  }
}

export async function adminClearMonitoringLogs(): Promise<{ error: string } | { success: true; deleted: number }> {
  try {
    await requireAdmin('full_access')
    const deleted = await clearAllMonitoringLogs()
    revalidatePath('/admin/monitoramento')
    return { success: true, deleted }
  } catch {
    return { error: 'Sem permissão ou falha ao apagar logs.' }
  }
}
