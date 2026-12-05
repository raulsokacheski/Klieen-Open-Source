import { NextResponse } from 'next/server'

import { getClientIp } from '@/lib/security/client-ip'
import { observeApiSecurityResponse } from '@/lib/security/observe-api'
import { checkRateLimit } from '@/lib/ratelimit'

export async function enforceRateLimit(
  req: Request,
  routeKey: string,
  limit: number,
  windowSeconds: number,
): Promise<NextResponse | null> {
  const ip = getClientIp(req)
  const rl = await checkRateLimit(ip, routeKey, limit, windowSeconds)
  if (rl.allowed) return null

  await observeApiSecurityResponse(req, 429, {
    context: { routeKey, limit, remaining: rl.remaining },
  })

  return NextResponse.json(
    { error: 'Too many requests. Please try again later.' },
    {
      status: 429,
      headers: { 'Retry-After': String(rl.resetInSeconds) },
    },
  )
}
