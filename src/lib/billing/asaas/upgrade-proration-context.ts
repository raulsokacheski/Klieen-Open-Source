import 'server-only'

import {
  calculateUpgradeProration,
  isPlanUpgrade,
  type UpgradeProrationResult,
} from '@/lib/billing/asaas/proration'
import {
  resolveBillingCycleEntitlement,
  resolveBillingCyclePeriod,
} from '@/lib/billing/asaas/billing-cycle-entitlement'
import { resolveCurrentPlanSlugForBillingChange } from '@/lib/billing/asaas/upgrade-proration-logic'
import type { PlanSlug } from '@/lib/plans/types'

export type UpgradeProrationContext = {
  proration: UpgradeProrationResult
  renewalNextDueDate: string
  currentPlanSlug: PlanSlug
}

export async function resolveUpgradeProrationForSubscription(input: {
  storedPlanSlug: PlanSlug | null
  parsedPlanSlug: PlanSlug | null
  targetPlanSlug: PlanSlug
  subscriptionId: string
  asaasCustomerId?: string | null
  billingCycleStart?: string | null
  billingCycleEnd?: string | null
  businessId?: string
}): Promise<UpgradeProrationContext | null> {
  const currentPlanSlug = resolveCurrentPlanSlugForBillingChange({
    storedPlanSlug: input.storedPlanSlug,
    parsedPlanSlug: input.parsedPlanSlug,
  })

  if (!currentPlanSlug || !isPlanUpgrade(currentPlanSlug, input.targetPlanSlug)) {
    return null
  }

  const entitlement = await resolveBillingCycleEntitlement({
    businessId: input.businessId ?? '',
    subscriptionId: input.subscriptionId,
    asaasCustomerId: input.asaasCustomerId ?? null,
    storedPlanSlug: input.storedPlanSlug,
    billingCycleStart: input.billingCycleStart,
    billingCycleEnd: input.billingCycleEnd,
  })
  if (!entitlement.eligible) return null

  const period = await resolveBillingCyclePeriod({
    subscriptionId: input.subscriptionId,
    billingCycleStart: entitlement.cycleStart ?? input.billingCycleStart,
    billingCycleEnd: entitlement.cycleEnd ?? input.billingCycleEnd,
  })
  if (!period) return null

  const proration =
    calculateUpgradeProration({
      fromPlanSlug: currentPlanSlug,
      toPlanSlug: input.targetPlanSlug,
      cycleStart: period.cycleStart,
      cycleEnd: period.cycleEnd,
      sourcePlanPaidInCurrentCycle: true,
    }) ?? null

  if (!proration) return null

  return {
    proration,
    renewalNextDueDate: period.cycleEnd,
    currentPlanSlug,
  }
}
