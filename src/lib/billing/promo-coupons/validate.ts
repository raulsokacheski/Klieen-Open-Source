import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'
import { isAsaasBillablePlan } from '@/lib/billing/asaas/constants'
import type { PlanSlug } from '@/lib/plans/types'
import { isPlanSlug } from '@/lib/plans/catalog'
import type { PromoCouponRow } from './types'
import { normalizePromoCouponCode } from './types'

type AdminClient = SupabaseClient

export type PromoCouponValidationError =
  | 'invalid_code'
  | 'not_found'
  | 'inactive'
  | 'not_started'
  | 'expired'
  | 'plan_not_applicable'
  | 'max_redemptions'
  | 'business_limit'

export const PROMO_COUPON_ERROR_MESSAGES: Record<PromoCouponValidationError, string> = {
  invalid_code: 'Informe um código de cupom válido.',
  not_found: 'Cupom não encontrado.',
  inactive: 'Este cupom não está mais ativo.',
  not_started: 'Este cupom ainda não está disponível.',
  expired: 'Este cupom expirou.',
  plan_not_applicable: 'Este cupom não se aplica a este plano.',
  max_redemptions: 'Este cupom atingiu o limite de usos.',
  business_limit: 'Você já utilizou este cupom.',
}

export async function fetchPromoCouponByCode(
  admin: AdminClient,
  rawCode: string,
): Promise<PromoCouponRow | null> {
  const code = normalizePromoCouponCode(rawCode)
  if (!code) return null

  const { data } = await admin.from('promo_coupons').select('*').eq('code', code).maybeSingle()
  return (data as PromoCouponRow | null) ?? null
}

export function validatePromoCouponRow(
  coupon: PromoCouponRow,
  planSlug: PlanSlug,
  now = new Date(),
): PromoCouponValidationError | null {
  if (!coupon.is_active) return 'inactive'

  if (coupon.starts_at && new Date(coupon.starts_at) > now) return 'not_started'
  if (coupon.ends_at && new Date(coupon.ends_at) < now) return 'expired'

  if (coupon.applicable_plan_slugs && coupon.applicable_plan_slugs.length > 0) {
    if (!coupon.applicable_plan_slugs.includes(planSlug)) return 'plan_not_applicable'
  }

  if (coupon.max_redemptions != null && coupon.redemption_count >= coupon.max_redemptions) {
    return 'max_redemptions'
  }

  return null
}

export async function validatePromoCouponForBusiness(
  admin: AdminClient,
  coupon: PromoCouponRow,
  businessId: string,
): Promise<PromoCouponValidationError | null> {
  const { count } = await admin
    .from('promo_coupon_redemptions')
    .select('id', { count: 'exact', head: true })
    .eq('coupon_id', coupon.id)
    .eq('business_id', businessId)
    .neq('status', 'cancelled')

  if ((count ?? 0) >= coupon.max_redemptions_per_business) {
    return 'business_limit'
  }

  return null
}

export async function loadAndValidatePromoCoupon(input: {
  admin: AdminClient
  code: string
  planSlug: string
  businessId?: string | null
}): Promise<
  | { coupon: PromoCouponRow }
  | { error: PromoCouponValidationError; message: string }
> {
  const code = normalizePromoCouponCode(input.code)
  if (!code) {
    return { error: 'invalid_code', message: PROMO_COUPON_ERROR_MESSAGES.invalid_code }
  }

  if (!isPlanSlug(input.planSlug) || !isAsaasBillablePlan(input.planSlug)) {
    return { error: 'plan_not_applicable', message: PROMO_COUPON_ERROR_MESSAGES.plan_not_applicable }
  }

  const coupon = await fetchPromoCouponByCode(input.admin, code)
  if (!coupon) {
    return { error: 'not_found', message: PROMO_COUPON_ERROR_MESSAGES.not_found }
  }

  const rowError = validatePromoCouponRow(coupon, input.planSlug)
  if (rowError) {
    return { error: rowError, message: PROMO_COUPON_ERROR_MESSAGES[rowError] }
  }

  if (input.businessId) {
    const businessError = await validatePromoCouponForBusiness(input.admin, coupon, input.businessId)
    if (businessError) {
      return { error: businessError, message: PROMO_COUPON_ERROR_MESSAGES[businessError] }
    }
  }

  return { coupon }
}

export async function redeemPromoCoupon(input: {
  admin: AdminClient
  coupon: PromoCouponRow
  businessId: string
  planSlug: PlanSlug
  userId: string
  fullMonthlyBrl: number
  effectiveMonthlyBrl: number
  benefitMonths: number
}): Promise<{ redemptionId: string } | { error: string }> {
  const snapshot = {
    code: input.coupon.code,
    benefit_type: input.coupon.benefit_type,
    benefit_amount: input.coupon.benefit_amount,
    duration_months: input.coupon.duration_months,
    name: input.coupon.name,
  }

  const { data: redemption, error: redemptionError } = await input.admin
    .from('promo_coupon_redemptions')
    .insert({
      coupon_id: input.coupon.id,
      business_id: input.businessId,
      plan_slug: input.planSlug,
      user_id: input.userId,
      benefit_snapshot: snapshot,
      remaining_months: input.benefitMonths,
      full_monthly_value_brl: input.fullMonthlyBrl,
      effective_monthly_value_brl: input.effectiveMonthlyBrl,
      status: 'active',
    })
    .select('id')
    .single()

  if (redemptionError || !redemption) {
    return { error: 'Não foi possível aplicar o cupom. Tente novamente.' }
  }

  const { data: updated, error: countError } = await input.admin
    .from('promo_coupons')
    .update({ redemption_count: input.coupon.redemption_count + 1, updated_at: new Date().toISOString() })
    .eq('id', input.coupon.id)
    .eq('redemption_count', input.coupon.redemption_count)
    .select('id')
    .maybeSingle()

  if (countError || !updated) {
    await input.admin.from('promo_coupon_redemptions').delete().eq('id', redemption.id)
    return { error: 'Este cupom acabou de atingir o limite de usos. Tente outro código.' }
  }

  const { error: linkError } = await input.admin
    .from('business_subscriptions')
    .update({ active_coupon_redemption_id: redemption.id })
    .eq('business_id', input.businessId)

  if (linkError) {
    await input.admin.from('promo_coupon_redemptions').delete().eq('id', redemption.id)
    await input.admin
      .from('promo_coupons')
      .update({ redemption_count: input.coupon.redemption_count })
      .eq('id', input.coupon.id)
    return { error: 'Não foi possível vincular o cupom. Tente novamente.' }
  }

  return { redemptionId: redemption.id }
}

export async function linkRedemptionToAsaasSubscription(
  admin: AdminClient,
  redemptionId: string,
  asaasSubscriptionId: string,
): Promise<void> {
  await admin
    .from('promo_coupon_redemptions')
    .update({ asaas_subscription_id: asaasSubscriptionId, updated_at: new Date().toISOString() })
    .eq('id', redemptionId)
}
