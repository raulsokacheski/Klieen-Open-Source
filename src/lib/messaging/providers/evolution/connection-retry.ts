import type { SendTextAttempt } from '@/lib/messaging/types'

/** Pausas entre tentativas quando a Evolution retorna socket fechado (Connection Closed). */
export const EVOLUTION_CONNECTION_RETRY_DELAYS_MS = [0, 1_500, 3_000] as const

export function isRetryableEvolutionConnectionError(attempt: SendTextAttempt): boolean {
  if (attempt.ok || attempt.recipientNotFound) return false
  const haystack = `${attempt.detail ?? ''} ${attempt.httpStatus ?? ''}`.toLowerCase()
  return (
    haystack.includes('connection closed')
    || haystack.includes('conexão fechada')
    || haystack.includes('conexao fechada')
  )
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}
