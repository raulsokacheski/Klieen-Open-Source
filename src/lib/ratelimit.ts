import Redis from 'ioredis'

let _client: Redis | null = null

function getClient(): Redis | null {
  if (!process.env.REDIS_URL) return null
  if (!_client) {
    _client = new Redis(process.env.REDIS_URL, {
      lazyConnect: true,
      enableReadyCheck: false,
      maxRetriesPerRequest: 1,
      // Never retry indefinitely — if Redis is down, fall back to allowed=true
      retryStrategy: () => null,
    })
    _client.on('error', (e) => console.error('[ratelimit] Redis error:', e.message))
  }
  return _client
}

export interface RateLimitResult {
  allowed: boolean
  limit: number
  remaining: number
  resetInSeconds: number
}

/**
 * Sliding-window rate limiter backed by Redis INCR + EXPIRE.
 *
 * Gracefully falls back to { allowed: true } when:
 *   - REDIS_URL is not set (local dev without Redis)
 *   - Redis is unreachable or returns an error
 *
 * Key format: rl:<routeKey>:<identifier>
 */
export async function checkRateLimit(
  identifier: string,
  routeKey: string,
  limit: number,
  windowSeconds: number,
): Promise<RateLimitResult> {
  const client = getClient()
  if (!client) {
    return { allowed: true, limit, remaining: limit, resetInSeconds: windowSeconds }
  }

  const key = `rl:${routeKey}:${identifier}`

  try {
    const pipeline = client.pipeline()
    pipeline.incr(key)
    pipeline.ttl(key)
    const results = await pipeline.exec()

    if (!results) {
      return { allowed: true, limit, remaining: limit, resetInSeconds: windowSeconds }
    }

    const count = results[0][1] as number
    const ttl = results[1][1] as number

    // Set expiry on first request in the window
    if (count === 1) {
      await client.expire(key, windowSeconds)
    }

    const remaining = Math.max(0, limit - count)
    const resetInSeconds = ttl > 0 ? ttl : windowSeconds

    return { allowed: count <= limit, limit, remaining, resetInSeconds }
  } catch (e) {
    console.error('[ratelimit] Error checking rate limit:', e)
    return { allowed: true, limit, remaining: limit, resetInSeconds: windowSeconds }
  }
}

/**
 * Extracts the requester's IP from Next.js request headers.
 * Prefers X-Forwarded-For (set by reverse proxies / load balancers).
 */
export function getRequestIp(req: { headers: { get(name: string): string | null } }): string {
  return (
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ??
    req.headers.get('x-real-ip') ??
    'unknown'
  )
}
