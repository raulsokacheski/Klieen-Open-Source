'use server'

import { createAdminClient } from '@/lib/db-client/admin'
import { createClient } from '@/lib/db-client/server'
import { isPlanSlug } from '@/lib/plans/catalog'
import { isAsaasBillablePlan } from '@/lib/billing/asaas/constants'
import {
  getCouponBenefit,
  getFullMonthlyBrl,
  pickBestCheckoutBenefit,
  loadAndValidatePromoCoupon,
  normalizePromoCouponCode,
  formatBenefitDueDateLabel,
  isFreeMonthsCouponWin,
  freePeriodExpiresAt,
  type AppliedCheckoutBenefit,
} from '@/lib/billing/promo-coupons'
import type { PlanSlug } from '@/lib/plans/types'

export type PromoCouponPreview = {
  valid: true
  code: string
  benefitLabel: string
  fullPriceCents: number
  effectivePriceCents: number
  totalSavingsCents: number
  benefitMonths: number
  appliedSource: AppliedCheckoutBenefit['source']
  freeUntilLabel: string | null
  checkoutMessage: string | null
  /** false = meses grátis internos, sem Asaas no checkout */
  requiresPayment: boolean
}

export type PromoCouponPreviewResult =
  | PromoCouponPreview
  | { valid: false; error: string }

function toCents(brl: number): number {
  return Math.round(brl * 100)
}

export async function validatePromoCoupon(input: {
  code: string
  planSlug: string
  businessId?: string | null
}): Promise<PromoCouponPreviewResult> {
  if (!isPlanSlug(input.planSlug) || !isAsaasBillablePlan(input.planSlug)) {
    return { valid: false, error: 'Plano inválido para cupom.' }
  }

  const planSlug = input.planSlug as PlanSlug
  const admin = createAdminClient()

  const validated = await loadAndValidatePromoCoupon({
    admin,
    code: input.code,
    planSlug,
    businessId: input.businessId ?? undefined,
  })

  if ('error' in validated) {
    return { valid: false, error: validated.message }
  }

  const best = pickBestCheckoutBenefit({
    planSlug,
    coupon: validated.coupon,
  })

  const couponBenefit = getCouponBenefit(validated.coupon, planSlug)

  const appliedSource = best.source
  let checkoutMessage: string | null = validated.coupon.description?.trim() || null
  const requiresPayment = !isFreeMonthsCouponWin(best)

  if (!requiresPayment) {
    checkoutMessage =
      checkoutMessage ??
      `Sem pagamento agora. O plano fica ativo por ${validated.coupon.duration_months} mês(es); ao vencer, renove em Configurações → Plano.`
  }

  let freeUntilLabel: string | null = null
  if (!requiresPayment) {
    freeUntilLabel = formatBenefitDueDateLabel(
      freePeriodExpiresAt(validated.coupon.duration_months).slice(0, 10),
    )
  } else if (best.source === 'coupon' && best.nextDueDate) {
    freeUntilLabel = formatBenefitDueDateLabel(best.nextDueDate)
  }

  return {
    valid: true,
    code: normalizePromoCouponCode(input.code),
    benefitLabel: best.source === 'coupon' ? couponBenefit.label : best.label,
    fullPriceCents: toCents(getFullMonthlyBrl(planSlug)),
    effectivePriceCents: toCents(best.effectiveMonthlyBrl),
    totalSavingsCents: toCents(best.totalSavingsBrl),
    benefitMonths: best.benefitMonths,
    appliedSource,
    freeUntilLabel,
    checkoutMessage,
    requiresPayment,
  }
}

/** Valida cupom com sessão autenticada (inclui limite por negócio). */
export async function validatePromoCouponForCheckout(input: {
  code: string
  planSlug: string
  businessId: string | null
}): Promise<PromoCouponPreviewResult> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return { valid: false, error: 'Faça login para aplicar um cupom.' }
  }

  if (!input.businessId) {
    return { valid: false, error: 'Cadastre um negócio antes de aplicar cupom.' }
  }

  return validatePromoCoupon({
    code: input.code,
    planSlug: input.planSlug,
    businessId: input.businessId,
  })
}
