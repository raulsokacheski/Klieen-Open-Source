'use server'

import { revalidatePath } from 'next/cache'

import { requireAdmin } from '@/lib/admin-auth'
import {
  clearAllSecurityLogs,
  fetchSecurityDigest,
  fetchSecurityLogs,
  parseSecurityPeriod,
} from '@/lib/security/server'

export async function getAdminSecurityLogs(opts: {
  page?: number
  period?: string
  category?: string
  threatLevel?: string
  reason?: string
  ip?: string
  q?: string
}) {
  await requireAdmin('full_access')

  const page = Math.max(1, opts.page ?? 1)
  const period = opts.period ?? 'today'
  const { from, to } = parseSecurityPeriod(period)

  const [logsResult, digest] = await Promise.all([
    fetchSecurityLogs({
      page,
      perPage: 50,
      from,
      to,
      category: opts.category || undefined,
      threatLevel: opts.threatLevel || undefined,
      reason: opts.reason || undefined,
      ip: opts.ip || undefined,
      q: opts.q || undefined,
    }),
    fetchSecurityDigest(from, to),
  ])

  return {
    ...logsResult,
    digest,
    period,
    page,
  }
}

export async function adminClearSecurityLogs(): Promise<
  { error: string } | { success: true; deleted: number }
> {
  try {
    await requireAdmin('full_access')
    const deleted = await clearAllSecurityLogs()
    revalidatePath('/admin/seguranca')
    return { success: true, deleted }
  } catch {
    return { error: 'Sem permissão ou falha ao apagar logs.' }
  }
}
