import 'server-only'

import { NextResponse } from 'next/server'

import { CORRELATION_HEADER } from '@/lib/monitoring/types'
import { createCorrelationId, logMonitorSafe } from '@/lib/monitoring/server'
import { SLOW_REQUEST_MS } from '@/lib/monitoring/thresholds'

type ApiHandler<Args extends unknown[]> = (
  ...args: Args
) => Promise<Response>

/**
 * Instrumenta rotas API com duration_ms + status_code.
 * Loga erros 4xx/5xx e requests acima do limiar de lentidão.
 */
export function withApiRouteMonitoring<Args extends unknown[]>(
  label: string,
  handler: ApiHandler<Args>,
): ApiHandler<Args> {
  return async (...args: Args) => {
    const startedAt = performance.now()
    const request = args[0]
    const req = request instanceof Request ? request : null
    let path: string | null = null
    let method: string | null = null
    let correlationId: string | null = null

    if (req) {
      try {
        path = new URL(req.url).pathname
      } catch {
        path = null
      }
      method = req.method
      correlationId = req.headers.get(CORRELATION_HEADER) ?? createCorrelationId()
    }

    try {
      const response = await handler(...args)
      const durationMs = Math.round(performance.now() - startedAt)
      const statusCode = response.status
      const shouldLog = statusCode >= 400 || durationMs >= SLOW_REQUEST_MS

      if (shouldLog) {
        void logMonitorSafe({
          level: statusCode >= 500 ? 'error' : statusCode >= 400 ? 'warn' : 'info',
          type: statusCode >= 500 ? 'server_error' : statusCode >= 400 ? 'request' : 'slow_request',
          message: `API ${label} → ${statusCode} (${durationMs}ms)`,
          summary: label.slice(0, 500),
          correlationId,
          path,
          method,
          statusCode,
          durationMs,
          context: { event: 'api_route', label },
        })
      }

      if (correlationId && response instanceof NextResponse) {
        response.headers.set(CORRELATION_HEADER, correlationId)
      }

      return response
    } catch (err) {
      const durationMs = Math.round(performance.now() - startedAt)
      const message = err instanceof Error ? err.message : String(err)
      void logMonitorSafe({
        level: 'error',
        type: 'server_error',
        message: `API ${label} threw: ${message}`.slice(0, 1000),
        summary: label.slice(0, 500),
        stack: err instanceof Error ? err.stack : null,
        correlationId,
        path,
        method,
        statusCode: 500,
        durationMs,
        context: { event: 'api_route_throw', label },
      })
      throw err
    }
  }
}
