const inflight = new Map<string, Promise<unknown>>()

/** True se já existe um fetch em andamento para a chave (waiter vai compartilhar). */
export function hasSingleflight(key: string): boolean {
  return inflight.has(key)
}

export function singleflightSize(): number {
  return inflight.size
}

/**
 * Deduplica trabalho assíncrono pela chave enquanto a promise original estiver pendente.
 * Waiters compartilhados evitam rajadas de fetches idênticos no mesmo processo Node.
 */
export function singleflight<T>(key: string, factory: () => Promise<T>): Promise<T> {
  const existing = inflight.get(key)
  if (existing) return existing as Promise<T>

  const promise = factory().finally(() => {
    if (inflight.get(key) === promise) inflight.delete(key)
  })
  inflight.set(key, promise)
  return promise
}
