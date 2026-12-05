import { NextRequest } from 'next/server'

import {
  jsonAttachmentResponse,
  logExportFilename,
  LOG_EXPORT_MAX_ROWS,
  LOG_EXPORT_PAGE_SIZE,
  requireAdminLogExportAccess,
} from '@/lib/admin/log-export'
import {
  fetchMonitoringDigest,
  fetchMonitoringLogsExport,
  parseMonitoringPeriod,
} from '@/lib/monitoring/server'
import { SLOW_TYPES } from '@/lib/monitoring/thresholds'

/**
 * GET /api/admin/monitoring/export
 *
 * Baixa logs de monitoramento (JSON) com os filtros da tela admin.
 * Requer admin full_access (sessão).
 */
export async function GET(request: NextRequest) {
  const auth = await requireAdminLogExportAccess()
  if (auth instanceof Response) return auth

  const params = request.nextUrl.searchParams
  const period = params.get('period') ?? 'today'
  const level = params.get('level') ?? ''
  const type = params.get('type') ?? ''
  const slowOnly = params.get('slow') === '1'
  const q = params.get('q') ?? ''
  const correlationId = params.get('correlationId') ?? ''
  const sessionId = params.get('sessionId') ?? ''

  const { from, to } = parseMonitoringPeriod(period)

  try {
    const [exportResult, digest] = await Promise.all([
      fetchMonitoringLogsExport(
        {
          from,
          to,
          level: level || undefined,
          type: type || undefined,
          slowOnly,
          q: q || undefined,
          correlationId: correlationId || undefined,
          sessionId: sessionId || undefined,
        },
        { pageSize: LOG_EXPORT_PAGE_SIZE, maxRows: LOG_EXPORT_MAX_ROWS },
      ),
      fetchMonitoringDigest(from, to),
    ])

    const body = {
      schema: 'klieen-monitoring-export-v1',
      exportedAt: new Date().toISOString(),
      hint:
        'Analise erros, lentidão (slow_request, slow_query, web_vital, page_load), rotas em digest.topSlowPaths, digest.authBreakdown (claims vs getUser, authMs p50/p95) e correlação por correlation_id.',
      filters: {
        period,
        from: from.toISOString(),
        to: to.toISOString(),
        level: level || null,
        type: type || null,
        slowOnly,
        slowTypes: slowOnly ? [...SLOW_TYPES] : null,
        q: q || null,
        correlationId: correlationId || null,
        sessionId: sessionId || null,
      },
      totalMatching: exportResult.total,
      exportedCount: exportResult.entries.length,
      truncated: exportResult.truncated,
      maxRows: LOG_EXPORT_MAX_ROWS,
      digest,
      entries: exportResult.entries,
    }

    return jsonAttachmentResponse(body, logExportFilename('klieen-monitoring'))
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erro interno'
    console.error('[admin/monitoring/export]', message)
    return Response.json({ error: 'Não foi possível exportar os logs.' }, { status: 500 })
  }
}
