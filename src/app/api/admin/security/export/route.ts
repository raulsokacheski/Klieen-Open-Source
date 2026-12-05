import { NextRequest } from 'next/server'

import {
  jsonAttachmentResponse,
  logExportFilename,
  LOG_EXPORT_MAX_ROWS,
  LOG_EXPORT_PAGE_SIZE,
  requireAdminLogExportAccess,
} from '@/lib/admin/log-export'
import {
  fetchSecurityDigest,
  fetchSecurityLogsExport,
  parseSecurityPeriod,
} from '@/lib/security/server'

/**
 * GET /api/admin/security/export
 *
 * Baixa logs de segurança (JSON) com os filtros da tela admin.
 * Requer admin full_access (sessão).
 */
export async function GET(request: NextRequest) {
  const auth = await requireAdminLogExportAccess()
  if (auth instanceof Response) return auth

  const params = request.nextUrl.searchParams
  const period = params.get('period') ?? 'today'
  const category = params.get('category') ?? ''
  const threatLevel = params.get('threatLevel') ?? ''
  const reason = params.get('reason') ?? ''
  const ip = params.get('ip') ?? ''
  const q = params.get('q') ?? ''

  const { from, to } = parseSecurityPeriod(period)

  try {
    const [exportResult, digest] = await Promise.all([
      fetchSecurityLogsExport(
        {
          from,
          to,
          category: category || undefined,
          threatLevel: threatLevel || undefined,
          reason: reason || undefined,
          ip: ip || undefined,
          q: q || undefined,
        },
        { pageSize: LOG_EXPORT_PAGE_SIZE, maxRows: LOG_EXPORT_MAX_ROWS },
      ),
      fetchSecurityDigest(from, to),
    ])

    const body = {
      schema: 'klieen-security-export-v1',
      exportedAt: new Date().toISOString(),
      hint:
        'Analise bots, rate_spike, api_auth_fail, posture digest.posture, IPs em digest.topSuspiciousIps e padrões por path.',
      filters: {
        period,
        from: from.toISOString(),
        to: to.toISOString(),
        category: category || null,
        threatLevel: threatLevel || null,
        reason: reason || null,
        ip: ip || null,
        q: q || null,
      },
      totalMatching: exportResult.total,
      exportedCount: exportResult.entries.length,
      truncated: exportResult.truncated,
      maxRows: LOG_EXPORT_MAX_ROWS,
      digest,
      entries: exportResult.entries,
    }

    return jsonAttachmentResponse(body, logExportFilename('klieen-security'))
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erro interno'
    console.error('[admin/security/export]', message)
    return Response.json({ error: 'Não foi possível exportar os logs.' }, { status: 500 })
  }
}
