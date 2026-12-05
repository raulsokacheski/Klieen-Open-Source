import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'
import { createAdminClient } from '@/lib/db-client/admin'
import { PLAN_CATALOG, isPlanSlug } from '@/lib/plans/catalog'
import type { PlanSlug } from '@/lib/plans/types'
import { isAsaasBillablePlan } from '@/lib/billing/asaas/constants'
import { addCalendarMonths, formatTodaySaoPaulo, pickBestCheckoutBenefit } from './compute'
import type { AppliedCheckoutBenefit, PromoCouponRow } from './types'
import { loadAndValidatePromoCoupon, redeemPromoCoupon } from './validate'

type AdminClient = SupabaseClient

export function freePeriodExpiresAt(durationMonths: number): string {
  const day = formatTodaySaoPaulo()
  const dateOnly = addCalendarMonths(day, durationMonths)
  return new Date(`${dateOnly}T23:59:59-03:00`).toISOString()
}

export function isFreeMonthsCouponWin(benefit: AppliedCheckoutBenefit): boolean {
  return benefit.source === 'coupon' && benefit.coupon?.benefit_type === 'free_months'
}

export async function activatePromoFreeMonthsPlan(input: {
  admin: AdminClient
  businessId: string
  userId: string
  planSlug: PlanSlug
  coupon: PromoCouponRow
}): Promise<{ redemptionId: string; expiresAt: string } | { error: string }> {
  const fullMonthlyBrl = PLAN_CATALOG[input.planSlug].priceCents / 100
  const expiresAt = freePeriodExpiresAt(input.coupon.duration_months)

  const redeemed = await redeemPromoCoupon({
    admin: input.admin,
    coupon: input.coupon,
    businessId: input.businessId,
    planSlug: input.planSlug,
    userId: input.userId,
    fullMonthlyBrl,
    effectiveMonthlyBrl: 0,
    benefitMonths: input.coupon.duration_months,
  })

  if ('error' in redeemed) return redeemed

  const { data: planRow } = await input.admin
    .from('subscription_plans')
    .select('id')
    .eq('slug', input.planSlug)
    .maybeSingle()

  if (!planRow?.id) {
    await input.admin.from('promo_coupon_redemptions').delete().eq('id', redeemed.redemptionId)
    await input.admin
      .from('business_subscriptions')
      .update({ active_coupon_redemption_id: null })
      .eq('business_id', input.businessId)
    return { error: 'Plano indisponível no momento.' }
  }

  const now = new Date().toISOString()

  const { error: subError } = await input.admin
    .from('business_subscriptions')
    .update({
      plan_id: planRow.id,
      starts_at: now,
      expires_at: expiresAt,
      asaas_subscription_id: null,
      asaas_customer_id: null,
      asaas_overdue_at: null,
      asaas_billing_cancelled_at: null,
      asaas_pending_checkout_at: null,
      conversion_offer_expires_at: null,
      notes: `promo_free_months_${input.coupon.code}`,
      updated_at: now,
    })
    .eq('business_id', input.businessId)

  if (subError) {
    await input.admin.from('promo_coupon_redemptions').delete().eq('id', redeemed.redemptionId)
    await input.admin
      .from('business_subscriptions')
      .update({ active_coupon_redemption_id: null })
      .eq('business_id', input.businessId)
    return { error: 'Não foi possível ativar o período grátis. Tente novamente.' }
  }

  return { redemptionId: redeemed.redemptionId, expiresAt }
}

export async function applyPromoCouponFreePeriodExpiryIfNeeded(businessId: string): Promise<boolean> {
  const admin = createAdminClient()

  const { data: sub } = await admin
    .from('business_subscriptions')
    .select('expires_at, active_coupon_redemption_id')
    .eq('business_id', businessId)
    .maybeSingle()

  if (!sub?.active_coupon_redemption_id || !sub.expires_at) return false
  if (new Date(sub.expires_at).getTime() > Date.now()) return false

  const { data: redemption } = await admin
    .from('promo_coupon_redemptions')
    .select('id, benefit_snapshot, status')
    .eq('id', sub.active_coupon_redemption_id)
    .maybeSingle()

  if (!redemption || redemption.status !== 'active') return false

  const snapshot = redemption.benefit_snapshot as { benefit_type?: string }
  if (snapshot.benefit_type !== 'free_months') return false

  const now = new Date().toISOString()

  await admin
    .from('promo_coupon_redemptions')
    .update({ remaining_months: 0, status: 'completed', updated_at: now })
    .eq('id', redemption.id)

  await admin
    .from('business_subscriptions')
    .update({ active_coupon_redemption_id: null, updated_at: now })
    .eq('business_id', businessId)

  return true
}

export async function resolveFreeMonthsCouponForCheckout(input: {
  admin: AdminClient
  code: string
  planSlug: string
  businessId: string
}): Promise<{ coupon: PromoCouponRow; expiresAt: string } | { error: string }> {
  if (!isPlanSlug(input.planSlug) || !isAsaasBillablePlan(input.planSlug)) {
    return { error: 'Plano inválido.' }
  }

  const planSlug = input.planSlug as PlanSlug

  const validated = await loadAndValidatePromoCoupon({
    admin: input.admin,
    code: input.code,
    planSlug,
    businessId: input.businessId,
  })

  if ('error' in validated) return { error: validated.message }

  if (validated.coupon.benefit_type !== 'free_months') {
    return { error: 'Este cupom exige pagamento no checkout.' }
  }

  const best = pickBestCheckoutBenefit({
    planSlug,
    coupon: validated.coupon,
  })

  if (!isFreeMonthsCouponWin(best)) {
    return { error: 'Outro benefício automático é maior que este cupom.' }
  }

  return {
    coupon: validated.coupon,
    expiresAt: freePeriodExpiresAt(validated.coupon.duration_months),
  }
}
