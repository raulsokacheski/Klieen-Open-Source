import { NextResponse } from 'next/server'

import {
  isClientIngestType,
  isMonitoringLevel,
  isMonitoringType,
} from '@/lib/monitoring/types'
import { createCorrelationId, logMonitorSafe, parseDeviceType } from '@/lib/monitoring/server'
import type { ClientIngestPayload } from '@/lib/monitoring/types'
import {
  isStaleActionFailureMessage,
  shouldAcceptStaleActionFailure,
} from '@/lib/monitoring/stale-action-dedupe'
import { SLOW_PAGE_MS } from '@/lib/monitoring/thresholds'
import { enforceRateLimit } from '@/lib/security/rate-limit'
import { getClientIp } from '@/lib/security/client-ip'
import { cookies } from 'next/headers'
import { createClient } from '@/lib/db-client/server'
import { hasSupabaseAuthCookie } from '@/lib/auth/proxy-paths'
import { withApiRouteMonitoring } from '@/lib/monitoring/with-api-route'

function resolveIngestLevel(
  type: string,
  levelRaw: string,
  durationMs: number | null,
): 'debug' | 'info' | 'warn' | 'error' | 'fatal' {
  if (isMonitoringLevel(levelRaw)) {
    if (type === 'client_error' || type === 'action_failure') {
      return levelRaw === 'fatal' ? 'fatal' : levelRaw === 'warn' ? 'warn' : 'error'
    }
    return levelRaw
  }
  if (type === 'web_vital' || type === 'page_load' || type === 'slow_request') {
    if (durationMs != null && durationMs >= SLOW_PAGE_MS) return 'warn'
    return 'info'
  }
  return 'error'
}

async function postIngest(request: Request) {
  const rateLimited = await enforceRateLimit(request, 'monitoring-ingest', 60, 60)
  if (rateLimited) return rateLimited

  let body: ClientIngestPayload
  try {
    body = (await request.json()) as ClientIngestPayload
  } catch {
    return NextResponse.json({ ok: false, error: 'invalid_json' }, { status: 400 })
  }

  const message = String(body.message ?? '').trim()
  if (!message) {
    return NextResponse.json({ ok: false, error: 'missing_message' }, { status: 400 })
  }

  const typeRaw = body.type ?? 'client_error'
  if (!isClientIngestType(typeRaw)) {
    return NextResponse.json({ ok: false, error: 'invalid_type' }, { status: 400 })
  }

  const levelRaw = body.level ?? 'error'
  const durationMs =
    typeof body.durationMs === 'number' && Number.isFinite(body.durationMs)
      ? Math.round(body.durationMs)
      : null
  const statusCode =
    typeof body.statusCode === 'number' &&
    Number.isFinite(body.statusCode) &&
    body.statusCode >= 100 &&
    body.statusCode < 600
      ? Math.round(body.statusCode)
      : null
  const level = resolveIngestLevel(typeRaw, levelRaw, durationMs)
  const type = isMonitoringType(typeRaw) ? typeRaw : 'client_error'

  let userId: string | null = null
  let actorEmail: string | null = null
  // Enriquecimento leve via getClaims (JWT local). Sem cookie → anônimo.
  // Não usar getUser aqui: sob saturação o ingest competia com o Auth (log 35s).
  try {
    const cookieStore = await cookies()
    if (hasSupabaseAuthCookie(cookieStore)) {
      const supabase = await createClient()
      const { data } = await supabase.auth.getClaims()
      const claims = data?.claims
      if (claims?.sub) {
        userId = claims.sub
        actorEmail = typeof claims.email === 'string' ? claims.email : null
      }
    }
  } catch {
    // ingest continua anônimo
  }

  const path = body.path ?? null
  if (
    type === 'action_failure' &&
    isStaleActionFailureMessage(message) &&
    !(await shouldAcceptStaleActionFailure(userId, path))
  ) {
    return NextResponse.json({ ok: true, deduped: true })
  }

  const userAgent = body.userAgent ?? request.headers.get('user-agent')
  const ip = getClientIp(request)

  await logMonitorSafe({
    level,
    type,
    message: message.slice(0, 1000),
    summary: message.slice(0, 500),
    stack: body.stack ?? null,
    correlationId: body.correlationId ?? createCorrelationId(),
    sessionId: body.sessionId ?? null,
    userId,
    actorEmail,
    path,
    durationMs,
    statusCode,
    userAgent,
    deviceType: parseDeviceType(userAgent),
    screenSize: body.screenSize ?? null,
    connectionType: body.connectionType ?? null,
    context: {
      event: 'client_ingest',
      ip,
      ...body.context,
    },
  })

  return NextResponse.json({ ok: true })
}

export const POST = withApiRouteMonitoring('monitoring/ingest', postIngest)
