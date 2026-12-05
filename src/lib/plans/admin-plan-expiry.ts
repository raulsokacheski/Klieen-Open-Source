import 'server-only'

import { createAdminClient } from '@/lib/db-client/admin'
import { isPlanSlug } from '@/lib/plans/catalog'
import { downgradeBusinessSubscriptionToGratis } from '@/lib/billing/asaas/lifecycle'
import { getAsaasConfig, subscriptionHasConfirmedPayment } from '@/lib/billing/asaas/client'
import { shouldDowngradeAdminAssignedPlan } from '@/lib/plans/admin-plan-expiry-logic'

export { shouldDowngradeAdminAssignedPlan } from '@/lib/plans/admin-plan-expiry-logic'

/** Downgrade automático quando validade definida pelo admin expira. */
export async function applyAdminAssignedPlanExpiryIfNeeded(businessId: string): Promise<boolean> {
  const admin = createAdminClient()

  const { data: sub } = await admin
    .from('business_subscriptions')
    .select(
      `
      expires_at,
      assigned_by,
      asaas_overdue_at,
      asaas_billing_cancelled_at,
      asaas_subscription_id,
      trial_activated_at,
      plan:subscription_plans ( slug )
    `,
    )
    .eq('business_id', businessId)
    .maybeSingle()

  if (!sub) return false

  const rawPlan = sub.plan as { slug: string } | { slug: string }[] | null | undefined
  const planRow = Array.isArray(rawPlan) ? rawPlan[0] : rawPlan
  const planSlug = planRow?.slug && isPlanSlug(planRow.slug) ? planRow.slug : null

  let hasPaidAsaasSubscription = false
  if (sub.asaas_subscription_id && getAsaasConfig()) {
    hasPaidAsaasSubscription = await subscriptionHasConfirmedPayment(sub.asaas_subscription_id)
  }

  if (
    !shouldDowngradeAdminAssignedPlan({
      expiresAt: sub.expires_at,
      planSlug,
      assignedBy: sub.assigned_by,
      asaasOverdueAt: sub.asaas_overdue_at,
      asaasBillingCancelledAt: sub.asaas_billing_cancelled_at,
      trialActivatedAt: sub.trial_activated_at,
      hasPaidAsaasSubscription,
    })
  ) {
    return false
  }

  return downgradeBusinessSubscriptionToGratis(businessId, 'admin_assigned_expired')
}
