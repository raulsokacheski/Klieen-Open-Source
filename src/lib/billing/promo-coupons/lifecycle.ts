import 'server-only'

import { createAdminClient } from '@/lib/db-client/admin'
import { updateAsaasSubscriptionValue } from '@/lib/billing/asaas/client'
import type { PromoCouponBenefitSnapshot } from '@/lib/billing/promo-coupons/types'

export async function advanceCouponRedemptionAfterPayment(businessId: string): Promise<void> {
  const admin = createAdminClient()

  const { data: sub } = await admin
    .from('business_subscriptions')
    .select('active_coupon_redemption_id')
    .eq('business_id', businessId)
    .maybeSingle()

  const redemptionId = sub?.active_coupon_redemption_id
  if (!redemptionId) return

  const { data: redemption } = await admin
    .from('promo_coupon_redemptions')
    .select('*')
    .eq('id', redemptionId)
    .eq('status', 'active')
    .maybeSingle()

  if (!redemption) return

  const snapshot = redemption.benefit_snapshot as PromoCouponBenefitSnapshot
  const now = new Date().toISOString()

  if (snapshot.benefit_type === 'free_months') {
    await admin
      .from('promo_coupon_redemptions')
      .update({ remaining_months: 0, status: 'completed', updated_at: now })
      .eq('id', redemptionId)

    await admin
      .from('business_subscriptions')
      .update({ active_coupon_redemption_id: null })
      .eq('business_id', businessId)
    return
  }

  const nextRemaining = redemption.remaining_months - 1

  if (nextRemaining <= 0) {
    if (redemption.asaas_subscription_id) {
      await updateAsaasSubscriptionValue(
        redemption.asaas_subscription_id,
        Number(redemption.full_monthly_value_brl),
      )
    }

    await admin
      .from('promo_coupon_redemptions')
      .update({ remaining_months: 0, status: 'completed', updated_at: now })
      .eq('id', redemptionId)

    await admin
      .from('business_subscriptions')
      .update({ active_coupon_redemption_id: null })
      .eq('business_id', businessId)
    return
  }

  await admin
    .from('promo_coupon_redemptions')
    .update({ remaining_months: nextRemaining, updated_at: now })
    .eq('id', redemptionId)
}

export async function cancelActiveCouponRedemption(businessId: string): Promise<void> {
  const admin = createAdminClient()

  const { data: sub } = await admin
    .from('business_subscriptions')
    .select('active_coupon_redemption_id')
    .eq('business_id', businessId)
    .maybeSingle()

  const redemptionId = sub?.active_coupon_redemption_id
  if (!redemptionId) return

  const now = new Date().toISOString()

  await admin
    .from('promo_coupon_redemptions')
    .update({ status: 'cancelled', updated_at: now })
    .eq('id', redemptionId)
    .eq('status', 'active')

  await admin
    .from('business_subscriptions')
    .update({ active_coupon_redemption_id: null })
    .eq('business_id', businessId)
}
