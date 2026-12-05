import type { SecurityLogInput } from '@/lib/security/types'

function securityLogSecret(): string | null {
  return process.env.SECURITY_LOG_SECRET ?? process.env.CRON_SECRET ?? null
}

/** Enfileira log via API interna — seguro para proxy (Edge). */
export function queueSecurityLog(origin: string, input: SecurityLogInput): void {
  const secret = securityLogSecret()
  if (!secret) return

  const body = JSON.stringify({
    category: input.category,
    reason: input.reason,
    threatLevel: input.threatLevel,
    ip: input.ip ?? null,
    path: input.path,
    method: input.method,
    statusCode: input.statusCode,
    durationMs: input.durationMs ?? 0,
    userAgent: input.userAgent ?? null,
    correlationId: input.correlationId ?? null,
    context: input.context ?? {},
  })

  try {
    fetch(`${origin}/api/internal/security-log`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${secret}`,
      },
      body,
      keepalive: true,
    }).catch(() => {})
  } catch {
    // fire-and-forget
  }
}
