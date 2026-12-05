import 'server-only'

import { revalidateTag, unstable_cache } from 'next/cache'

import type { BookingRequest } from '@/lib/actions/booking-request'
import { reportsBookingDateRange } from '@/lib/booking/dashboard-booking-range'
import {
  computeConvenioUsageStats,
  type ConvenioUsageStats,
} from '@/lib/dashboard/convenio-usage-stats'
import {
  computeReportsStats,
  type ReportsStats,
} from '@/lib/dashboard/reports-stats'
import { fetchBookingRequestsInDateRangeForCache } from '@/lib/dashboard/reports-booking-queries'

// unstable_cache: ReportsDataScope validado pelo caller; callback → reports-booking-queries (admin). Ver unstable-cache.mdc

export type ReportsDataScope = {
  businessId: string
  professionalId?: string | null
  professionalIds?: string[] | null
}

export type CachedReportsBookingData = {
  requests: BookingRequest[]
  stats: ReportsStats
  convenioUsage: ConvenioUsageStats
}

function reportsCacheKey(scope: ReportsDataScope): string {
  const profs = scope.professionalIds?.slice().sort().join(',') ?? ''
  return `${scope.businessId}:${scope.professionalId ?? ''}:${profs}`
}

async function loadReportsBookingData(scope: ReportsDataScope): Promise<CachedReportsBookingData> {
  const bookingRange = reportsBookingDateRange()
  const requests = await fetchBookingRequestsInDateRangeForCache({
    businessId: scope.businessId,
    professionalId: scope.professionalId ?? undefined,
    professionalIds: scope.professionalIds ?? undefined,
    dateFrom: bookingRange.dateFrom,
    dateTo: bookingRange.dateTo,
    statuses: ['pending', 'contacted', 'scheduled', 'done', 'late', 'cancelled'],
  })

  const stats = computeReportsStats(requests)
  const convenioUsage = computeConvenioUsageStats(requests, scope.professionalId ?? undefined)

  return { requests, stats, convenioUsage }
}

export async function getCachedReportsBookingData(
  scope: ReportsDataScope,
): Promise<CachedReportsBookingData> {
  const key = reportsCacheKey(scope)
  return unstable_cache(
    () => loadReportsBookingData(scope),
    [`reports-booking-data-${key}`],
    { revalidate: 90, tags: [`reports-${scope.businessId}`] },
  )()
}

export function revalidateReportsCacheTag(businessId: string): void {
  revalidateTag(`reports-${businessId}`, 'max')
}
