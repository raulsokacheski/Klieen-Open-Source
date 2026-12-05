/**
 * Dedupe de action_failure stale no ingest.
 * Prefere Redis (global entre instâncias); fallback in-memory por processo.
 */

import { checkRateLimit } from '@/lib/ratelimit'

const WINDOW_MS = 60_000
const seen = new Map<string, number>()

export function isStaleActionFailureMessage(message: string): boolean {
  const m = message.toLowerCase()
  return (
    m.includes('server action desatualizada') ||
    m.includes('unrecognizedactionerror') ||
    m.includes('was not found on the server') ||
    m.includes('failed to find server action') ||
    m.includes('minified react error #310') ||
    m.includes('rendered more hooks than during the previous render')
  )
}

function prune(now: number) {
  for (const [key, ts] of seen) {
    if (now - ts > WINDOW_MS) seen.delete(key)
  }
}

function acceptLocally(key: string): boolean {
  const now = Date.now()
  if (seen.size > 500) prune(now)
  const prev = seen.get(key)
  if (prev != null && now - prev < WINDOW_MS) return false
  seen.set(key, now)
  return true
}

/** Retorna true se o evento deve ser gravado; false se é duplicata na janela. */
export async function shouldAcceptStaleActionFailure(
  userId: string | null,
  path: string | null,
): Promise<boolean> {
  const key = `${userId ?? 'anon'}|${path ?? '/'}`

  const rl = await checkRateLimit(key, 'monitoring-stale-action', 1, 60)
  if (!rl.allowed) return false

  // Sem Redis (allowed=true sempre): ainda dedupe por processo.
  if (!process.env.REDIS_URL) {
    return acceptLocally(key)
  }

  // Com Redis: o limite global já é a fonte da verdade.
  return true
}
