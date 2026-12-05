'use server'

import { createAdminClient } from '@/lib/db-client/admin'
import { createClient } from '@/lib/db-client/server'
import { getAsaasSubscription } from '@/lib/billing/asaas/client'
import { parseAsaasExternalReference, isAsaasBillablePlan } from '@/lib/billing/asaas/constants'
import {
  resolveUpgradeProrationForSubscription,
} from '@/lib/billing/asaas/upgrade-proration-context'
import type { UpgradeProrationResult } from '@/lib/billing/asaas/proration'
import { isPlanSlug, PLAN_CATALOG } from '@/lib/plans/catalog'
import type { PlanSlug } from '@/lib/plans/types'

export type PlanUpgradeCheckoutPreview =
  | {
      isUpgrade: true
      currentPlanSlug: PlanSlug
      currentPlanName: string
      proration: UpgradeProrationResult
    }
  | { isUpgrade: false }

function parseStoredPlanSlug(rawPlan: unknown): PlanSlug | null {
  const planRow = Array.isArray(rawPlan) ? rawPlan[0] : rawPlan
  if (!planRow || typeof planRow !== 'object') return null
  const slug = (planRow as { slug?: string }).slug
  return slug && isPlanSlug(slug) ? slug : null
}

export async function getPlanUpgradeCheckoutPreview(
  businessId: string,
  targetPlanSlug: PlanSlug,
): Promise<PlanUpgradeCheckoutPreview | null> {
  if (!isAsaasBillablePlan(targetPlanSlug)) return { isUpgrade: false }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return null

  const admin = createAdminClient()
  const { data: business } = await admin
    .from('businesses')
    .select('id, user_id')
    .eq('id', businessId)
    .maybeSingle()

  if (!business || business.user_id !== user.id) return null

  const { data: sub } = await admin
    .from('business_subscriptions')
    .select(
      `
      asaas_subscription_id,
      asaas_customer_id,
      asaas_billing_cancelled_at,
      billing_cycle_start,
      billing_cycle_end,
      plan:subscription_plans ( slug )
    `,
    )
    .eq('business_id', businessId)
    .maybeSingle()

  if (!sub?.asaas_subscription_id || sub.asaas_billing_cancelled_at) {
    return { isUpgrade: false }
  }

  const storedPlanSlug = parseStoredPlanSlug(sub.plan)
  const existing = await getAsaasSubscription(sub.asaas_subscription_id)
  if (!existing || existing.deleted || existing.status === 'INACTIVE' || existing.status === 'EXPIRED') {
    return { isUpgrade: false }
  }

  const parsed = parseAsaasExternalReference(existing.externalReference)
  const parsedPlanSlug =
    parsed?.businessId === businessId && isPlanSlug(parsed.planSlug) ? parsed.planSlug : null

  const upgrade = await resolveUpgradeProrationForSubscription({
    businessId,
    storedPlanSlug,
    parsedPlanSlug,
    targetPlanSlug,
    subscriptionId: sub.asaas_subscription_id,
    asaasCustomerId: sub.asaas_customer_id ?? null,
    billingCycleStart: sub.billing_cycle_start ?? null,
    billingCycleEnd: sub.billing_cycle_end ?? null,
  })

  if (!upgrade) return { isUpgrade: false }

  return {
    isUpgrade: true,
    currentPlanSlug: upgrade.currentPlanSlug,
    currentPlanName: PLAN_CATALOG[upgrade.currentPlanSlug].name,
    proration: upgrade.proration,
  }
}
