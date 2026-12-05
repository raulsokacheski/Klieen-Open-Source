import { getBusinessPlanCapabilities, hasPlanFeature } from '@/lib/plans/resolve-user-plan'
import type { PlanFeatureKey } from '@/lib/plans/types'
import { getMotivoForPlanFeature } from '@/lib/plans/plan-marketing'
import { PlanUpgradeNotice } from './PlanUpgradeNotice'

type Props = {
  businessId: string
  feature: PlanFeatureKey
  title: string
  description?: string
  children: React.ReactNode
}

/** Full-page gate: renders upgrade notice when the business plan lacks the feature. */
export async function PlanModulePage({ businessId, feature, title, description, children }: Props) {
  const caps = await getBusinessPlanCapabilities(businessId)
  if (!hasPlanFeature(caps, feature)) {
    return (
      <PlanUpgradeNotice
        title={title}
        description={description}
        motivo={getMotivoForPlanFeature(feature)}
      />
    )
  }
  return <>{children}</>
}
