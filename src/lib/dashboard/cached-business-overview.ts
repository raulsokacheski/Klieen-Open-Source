import 'server-only'

import { revalidateTag, unstable_cache } from 'next/cache'

import { loadBusinessDashboardOverview } from '@/lib/actions/business-overview'
import { getBDashboardOwnerBusiness } from '@/lib/secretariado/b-dashboard-page'

// unstable_cache: cookies() só fora (getBDashboardOwnerBusiness); callback → admin (*-queries). Ver unstable-cache.mdc

export async function getCachedBusinessDashboardOverview() {
  const business = await getBDashboardOwnerBusiness()
  if (!business) return null

  const meta = { id: business.id, name: business.name, slug: business.slug }

  try {
    return await unstable_cache(
      () => loadBusinessDashboardOverview(meta),
      [`business-overview-${meta.id}`],
      { revalidate: 180, tags: [`business-overview-${meta.id}`] },
    )()
  } catch (err) {
    console.error('[getCachedBusinessDashboardOverview]', meta.id, err)
    throw err
  }
}

export function revalidateBusinessOverviewCacheTag(businessId: string): void {
  revalidateTag(`business-overview-${businessId}`, 'max')
}
