import { NextResponse } from 'next/server'

import { logSecurityTrafficSafe } from '@/lib/security/server'
import type { SecurityLogInput } from '@/lib/security/types'

type IngestBody = {
  category?: SecurityLogInput['category']
  reason?: SecurityLogInput['reason']
  threatLevel?: SecurityLogInput['threatLevel']
  ip?: string | null
  path?: string
  method?: string
  statusCode?: number
  durationMs?: number
  userAgent?: string | null
  correlationId?: string | null
  context?: Record<string, unknown>
}

function isAuthorized(request: Request): boolean {
  const secret = process.env.SECURITY_LOG_SECRET ?? process.env.CRON_SECRET
  if (!secret) return false
  return request.headers.get('authorization') === `Bearer ${secret}`
}

export async function POST(request: Request) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ ok: false }, { status: 401 })
  }

  let body: IngestBody
  try {
    body = (await request.json()) as IngestBody
  } catch {
    return NextResponse.json({ ok: false, error: 'invalid_json' }, { status: 400 })
  }

  if (!body.path || !body.method || body.statusCode == null) {
    return NextResponse.json({ ok: false, error: 'missing_fields' }, { status: 400 })
  }

  if (!body.category || !body.reason || !body.threatLevel) {
    return NextResponse.json({ ok: false, error: 'missing_classification' }, { status: 400 })
  }

  await logSecurityTrafficSafe({
    category: body.category,
    reason: body.reason,
    threatLevel: body.threatLevel,
    ip: body.ip ?? null,
    path: body.path,
    method: body.method,
    statusCode: body.statusCode,
    durationMs: body.durationMs ?? 0,
    userAgent: body.userAgent ?? null,
    correlationId: body.correlationId ?? null,
    context: body.context,
  })

  return NextResponse.json({ ok: true })
}
