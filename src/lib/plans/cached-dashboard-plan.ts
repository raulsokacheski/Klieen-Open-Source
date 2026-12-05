import 'server-only'

import { unstable_cache } from 'next/cache'

import { getBusinessPlanCapabilities } from './resolve-user-plan'
import type { DashboardPlanSnapshot } from './dashboard-plan'

// unstable_cache: businessId validado pelo caller; callback → getBusinessPlanCapabilities (admin). Ver unstable-cache.mdc

export async function getCachedBusinessPlanSnapshot(
  businessId: string,
): Promise<DashboardPlanSnapshot> {
  return unstable_cache(
    async () => {
      const caps = await getBusinessPlanCapabilities(businessId)
      return {
        slug: caps.slug,
        name: caps.name,
        features: caps.features,
      }
    },
    [`business-plan-snapshot-${businessId}`],
    { revalidate: 120, tags: [`plan-${businessId}`] },
  )()
}
