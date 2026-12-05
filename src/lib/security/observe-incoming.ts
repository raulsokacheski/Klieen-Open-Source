import type { NextRequest } from 'next/server'

import { getClientIp } from '@/lib/security/client-ip'
import { queueSecurityLog } from '@/lib/security/queue-log'
import type { SecurityLogInput } from '@/lib/security/types'
import { classifyTraffic, shouldSkipSecurityPath } from '@/lib/security/utils'

export function observeIncomingSecurity(
  request: NextRequest,
  opts?: {
    statusCode?: number
    override?: Pick<SecurityLogInput, 'category' | 'reason' | 'threatLevel'>
    context?: Record<string, unknown>
  },
): void {
  const pathname = request.nextUrl.pathname
  if (shouldSkipSecurityPath(pathname)) return

  const statusCode = opts?.statusCode ?? 404
  const userAgent = request.headers.get('user-agent')

  const classification =
    opts?.override ??
    classifyTraffic({ userAgent, path: pathname, statusCode })

  if (!classification) return

  queueSecurityLog(request.nextUrl.origin, {
    category: classification.category,
    reason: classification.reason,
    threatLevel: classification.threatLevel,
    ip: getClientIp(request),
    path: pathname,
    method: request.method,
    statusCode,
    durationMs: 0,
    userAgent,
    context: opts?.context,
  })
}
