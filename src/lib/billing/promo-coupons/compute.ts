import 'server-only'



import { PLAN_CATALOG } from '@/lib/plans/catalog'

import type { PlanSlug } from '@/lib/plans/types'

import type { AppliedCheckoutBenefit, PromoCouponBenefitType, PromoCouponRow } from './types'

import { formatCouponBenefitLabel } from './labels'

import { withKlieenBillingMerchant } from '@/lib/billing/klieen-billing-disclosure'



const SAO_PAULO_TZ = 'America/Sao_Paulo'



export function roundBrl(value: number): number {

  return Math.round(value * 100) / 100

}



export function getFullMonthlyBrl(planSlug: PlanSlug): number {

  return roundBrl(PLAN_CATALOG[planSlug].priceCents / 100)

}



export function getNoBenefit(planSlug: PlanSlug): AppliedCheckoutBenefit {

  const full = getFullMonthlyBrl(planSlug)

  return {

    source: 'none',

    effectiveMonthlyBrl: full,

    fullMonthlyBrl: full,

    benefitMonths: 0,

    label: '',

    totalSavingsBrl: 0,

    firstCycleSavingsBrl: 0,

  }

}



export function computeCouponEffectiveMonthlyBrl(

  coupon: Pick<PromoCouponRow, 'benefit_type' | 'benefit_amount'>,

  fullMonthlyBrl: number,

): number {

  if (coupon.benefit_type === 'free_months') {

    return 0

  }

  if (coupon.benefit_type === 'percent_off') {

    const pct = Math.min(100, Math.max(0, coupon.benefit_amount))

    return roundBrl(fullMonthlyBrl * (1 - pct / 100))

  }

  const fixedBrl = coupon.benefit_amount / 100

  return roundBrl(Math.max(0, fullMonthlyBrl - fixedBrl))

}



export function computeCouponTotalSavingsBrl(

  coupon: Pick<PromoCouponRow, 'benefit_type' | 'benefit_amount' | 'duration_months'>,

  fullMonthlyBrl: number,

): number {

  const effective = computeCouponEffectiveMonthlyBrl(coupon, fullMonthlyBrl)

  const months = coupon.duration_months

  if (coupon.benefit_type === 'free_months') {

    return roundBrl(fullMonthlyBrl * months)

  }

  return roundBrl((fullMonthlyBrl - effective) * months)

}



export function computeCouponFirstCycleSavingsBrl(

  coupon: Pick<PromoCouponRow, 'benefit_type' | 'benefit_amount' | 'duration_months'>,

  fullMonthlyBrl: number,

): number {

  const effective = computeCouponEffectiveMonthlyBrl(coupon, fullMonthlyBrl)

  if (coupon.benefit_type === 'free_months') {

    return roundBrl(fullMonthlyBrl)

  }

  return roundBrl(fullMonthlyBrl - effective)

}



export { formatCouponBenefitLabel } from './labels'



export function getCouponBenefit(coupon: PromoCouponRow, planSlug: PlanSlug): AppliedCheckoutBenefit {

  const full = getFullMonthlyBrl(planSlug)

  const effective = computeCouponEffectiveMonthlyBrl(coupon, full)

  const firstCycle = computeCouponFirstCycleSavingsBrl(coupon, full)

  const total = computeCouponTotalSavingsBrl(coupon, full)

  const label = formatCouponBenefitLabel(coupon)



  const skipAsaasCheckout = coupon.benefit_type === 'free_months'



  return {

    source: 'coupon',

    effectiveMonthlyBrl: effective,

    fullMonthlyBrl: full,

    benefitMonths: coupon.duration_months,

    label,

    coupon,

    skipAsaasCheckout,

    totalSavingsBrl: total,

    firstCycleSavingsBrl: firstCycle,

  }

}



/** Escolhe o maior benefício entre base e cupom. */

export function pickBestCheckoutBenefit(input: {

  planSlug: PlanSlug

  coupon: PromoCouponRow | null

}): AppliedCheckoutBenefit {

  const base = getNoBenefit(input.planSlug)

  if (!input.coupon) return base



  const couponBenefit = getCouponBenefit(input.coupon, input.planSlug)

  return couponBenefit.totalSavingsBrl > base.totalSavingsBrl ? couponBenefit : base

}



export function formatTodaySaoPaulo(): string {

  return new Intl.DateTimeFormat('en-CA', {

    timeZone: SAO_PAULO_TZ,

    year: 'numeric',

    month: '2-digit',

    day: '2-digit',

  }).format(new Date())

}



export function addCalendarMonths(day: string, months: number): string {

  const [y, m, d] = day.split('-').map(Number)

  const date = new Date(Date.UTC(y, m - 1, d, 12))

  date.setUTCMonth(date.getUTCMonth() + months)

  return date.toISOString().slice(0, 10)

}



export function formatBenefitDueDateLabel(isoDate: string): string {

  const [y, m, d] = isoDate.split('-').map(Number)

  const date = new Date(y, m - 1, d)

  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', year: 'numeric' })

}



export function buildSubscriptionDescriptionWithBenefit(input: {

  planName: string

  businessName: string

  benefit: AppliedCheckoutBenefit

}): string {

  const base = `KLIEEN ${input.planName} — ${input.businessName}`

  if (input.benefit.source === 'none') return withKlieenBillingMerchant(base)

  const code = input.benefit.coupon?.code ?? 'cupom'

  return withKlieenBillingMerchant(`${base}: ${input.benefit.label} (cupom ${code}).`)

}



export function isBenefitType(value: string): value is PromoCouponBenefitType {

  return value === 'percent_off' || value === 'fixed_amount_off' || value === 'free_months'

}


