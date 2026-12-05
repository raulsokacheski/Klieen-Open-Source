import 'server-only'

import { unstable_cache } from 'next/cache'

import {
  countPendingBookingRequestsForNav,
  countWaitingCheckInForNav,
  type NavCountsScopeInput,
} from '@/lib/dashboard/nav-counts-queries'

// unstable_cache: escopo (NavCountsScopeInput) validado no layout; callback → nav-counts-queries (admin). Ver unstable-cache.mdc

export type { NavCountsScopeInput }

function navCountsCacheKey(scope: NavCountsScopeInput): string {
  const loc = scope.locationIds?.join(',') ?? ''
  const profs = scope.professionalIds?.join(',') ?? ''
  return `${scope.businessId}:${scope.professionalId ?? ''}:${profs}:${loc}`
}

export async function getCachedWaitingCheckInCount(scope: NavCountsScopeInput): Promise<number> {
  const key = navCountsCacheKey(scope)
  return unstable_cache(
    () => countWaitingCheckInForNav(scope),
    [`waiting-checkin-${key}`],
    { revalidate: 60, tags: [`nav-counts-${scope.businessId}`] },
  )()
}

export async function getCachedPendingBookingRequestsCount(
  scope: NavCountsScopeInput,
): Promise<number> {
  const key = navCountsCacheKey(scope)
  return unstable_cache(
    () => countPendingBookingRequestsForNav(scope),
    [`pending-requests-${key}`],
    { revalidate: 60, tags: [`nav-counts-${scope.businessId}`] },
  )()
}
