import { NextResponse } from 'next/server'

import { getClientIp } from '@/lib/security/client-ip'
import { logSecurityTrafficSafe } from '@/lib/security/server'
import type { SecurityLogInput } from '@/lib/security/types'
import { classifyTraffic } from '@/lib/security/utils'

export async function observeApiSecurityResponse(
  req: Request,
  statusCode: number,
  opts?: { durationMs?: number; correlationId?: string | null; context?: Record<string, unknown> },
): Promise<void> {
  const url = new URL(req.url)
  const path = url.pathname
  const userAgent = req.headers.get('user-agent')
  const classification = classifyTraffic({ userAgent, path, statusCode })
  if (!classification) return

  await logSecurityTrafficSafe(buildInput(req, classification, statusCode, opts))
}

function buildInput(
  req: Request,
  classification: { category: SecurityLogInput['category']; reason: SecurityLogInput['reason']; threatLevel: SecurityLogInput['threatLevel'] },
  statusCode: number,
  opts?: { durationMs?: number; correlationId?: string | null; context?: Record<string, unknown> },
): SecurityLogInput {
  const url = new URL(req.url)
  return {
    category: classification.category,
    reason: classification.reason,
    threatLevel: classification.threatLevel,
    ip: getClientIp(req),
    path: url.pathname,
    method: req.method,
    statusCode,
    durationMs: opts?.durationMs ?? 0,
    userAgent: req.headers.get('user-agent'),
    correlationId: opts?.correlationId ?? null,
    context: opts?.context,
  }
}

export function jsonWithSecurityObserve(
  req: Request,
  body: unknown,
  init: ResponseInit & { durationMs?: number },
): NextResponse {
  const status = init.status ?? 200
  void observeApiSecurityResponse(req, status, { durationMs: init.durationMs ?? 0 })
  return NextResponse.json(body, init)
}
