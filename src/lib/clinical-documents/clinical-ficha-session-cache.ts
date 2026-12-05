import { getClinicalFichaForSession } from '@/lib/actions/clinical-ficha'

export type ClinicalFichaSessionResult = Awaited<ReturnType<typeof getClinicalFichaForSession>>

type CacheEntry = {
  promise: Promise<ClinicalFichaSessionResult>
  value?: ClinicalFichaSessionResult
}

const cache = new Map<string, CacheEntry>()

export function clinicalFichaSessionCacheKey(
  businessId: string,
  bookingId: string,
  schemaId: string,
): string {
  return `${businessId}:${bookingId}:${schemaId}`
}

export function getResolvedClinicalFichaSession(
  businessId: string,
  bookingId: string,
  schemaId: string,
): ClinicalFichaSessionResult | null {
  const key = clinicalFichaSessionCacheKey(businessId, bookingId, schemaId)
  return cache.get(key)?.value ?? null
}

export function getCachedClinicalFichaForSession(
  businessId: string,
  bookingId: string,
  schemaId: string,
): Promise<ClinicalFichaSessionResult> {
  const key = clinicalFichaSessionCacheKey(businessId, bookingId, schemaId)
  let entry = cache.get(key)
  if (!entry) {
    const promise = getClinicalFichaForSession(bookingId, schemaId).then(result => {
      entry!.value = result
      return result
    })
    entry = { promise }
    cache.set(key, entry)
  }
  return entry.promise
}

export function invalidateClinicalFichaSessionCache(
  businessId: string,
  bookingId: string,
  schemaId: string,
): void {
  cache.delete(clinicalFichaSessionCacheKey(businessId, bookingId, schemaId))
}
