import 'server-only'

import { headers } from 'next/headers'

import { CORRELATION_HEADER } from '@/lib/monitoring/types'
import { logMonitorSafe } from '@/lib/monitoring/server'
import { SLOW_QUERY_MS, SLOW_REQUEST_MS } from '@/lib/monitoring/thresholds'

export type TimingContext = {
  correlationId?: string | null
  path?: string | null
  method?: string | null
  userId?: string | null
  actorEmail?: string | null
}

type TimingOpts = {
  thresholdMs?: number
  type?: 'slow_request' | 'slow_query'
  /** Estático ou lazy (avaliado só se o threshold for atingido). */
  context?: Record<string, unknown> | (() => Record<string, unknown>)
} & TimingContext

async function resolveRequestContext(): Promise<TimingContext> {
  try {
    const h = await headers()
    return {
      correlationId: h.get(CORRELATION_HEADER),
      path: h.get('x-pathname') ?? h.get('x-invoke-path'),
      method: h.get('x-http-method') ?? null,
    }
  } catch {
    return {}
  }
}

function resolveContext(
  context: TimingOpts['context'],
): Record<string, unknown> {
  if (!context) return {}
  return typeof context === 'function' ? context() : context
}

export async function withTiming<T>(
  label: string,
  fn: () => Promise<T>,
  opts?: TimingOpts,
): Promise<T> {
  const start = performance.now()
  try {
    return await fn()
  } finally {
    const durationMs = Math.round(performance.now() - start)
    const threshold = opts?.thresholdMs ?? SLOW_REQUEST_MS
    if (durationMs >= threshold) {
      const reqCtx = opts?.correlationId != null ? {} : await resolveRequestContext()
      const extra = resolveContext(opts?.context)
      void logMonitorSafe({
        level: durationMs >= threshold * 2 ? 'warn' : 'info',
        type: opts?.type ?? 'slow_request',
        message: `${label} (${durationMs}ms)`,
        summary: label.slice(0, 500),
        durationMs,
        correlationId: opts?.correlationId ?? reqCtx.correlationId ?? null,
        path: opts?.path ?? reqCtx.path ?? null,
        method: opts?.method ?? reqCtx.method ?? null,
        userId: opts?.userId ?? null,
        actorEmail: opts?.actorEmail ?? null,
        context: { label, ...extra },
      })
    }
  }
}

export async function instrumentSupabaseQuery<T>(
  operation: string,
  table: string,
  fn: () => Promise<T>,
  opts?: TimingContext & {
    context?: Record<string, unknown> | (() => Record<string, unknown>)
  },
): Promise<T> {
  const { context, ...timing } = opts ?? {}
  return withTiming(`${operation} ${table}`, fn, {
    thresholdMs: SLOW_QUERY_MS,
    type: 'slow_query',
    context: () => ({
      operation,
      table,
      ...resolveContext(context),
    }),
    ...timing,
  })
}

export async function instrumentServerAction<T>(
  name: string,
  fn: () => Promise<T>,
  opts?: TimingContext & {
    context?: Record<string, unknown> | (() => Record<string, unknown>)
  },
): Promise<T> {
  const { context, ...timing } = opts ?? {}
  return withTiming(`action:${name}`, fn, {
    thresholdMs: SLOW_REQUEST_MS,
    type: 'slow_request',
    context: () => ({
      action: name,
      ...resolveContext(context),
    }),
    ...timing,
  })
}
