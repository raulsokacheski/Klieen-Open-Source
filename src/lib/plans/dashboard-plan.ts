import 'server-only'

import { getBusinessPlanCapabilities } from './resolve-user-plan'
import type { PlanFeatures, PlanSlug } from './types'

/** Serializable plan snapshot for dashboard layouts and client nav. */
export type DashboardPlanSnapshot = {
  slug: PlanSlug
  name: string
  features: PlanFeatures
}

export async function getBusinessPlanSnapshot(businessId: string): Promise<DashboardPlanSnapshot> {
  const caps = await getBusinessPlanCapabilities(businessId)
  return {
    slug: caps.slug,
    name: caps.name,
    features: caps.features,
  }
}

export { hasAnyWhatsAppNotificationFeature, snapshotHasFeature, transactionalEventPlanFeature } from './dashboard-plan-utils'
