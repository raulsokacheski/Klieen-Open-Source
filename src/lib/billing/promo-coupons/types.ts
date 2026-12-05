import 'server-only'

export type PromoCouponBenefitType = 'percent_off' | 'fixed_amount_off' | 'free_months'

export type PromoCouponRedemptionStatus = 'active' | 'completed' | 'cancelled'

export interface PromoCouponRow {
  id: string
  code: string
  name: string
  description: string | null
  benefit_type: PromoCouponBenefitType
  benefit_amount: number
  duration_months: number
  applicable_plan_slugs: string[] | null
  starts_at: string | null
  ends_at: string | null
  max_redemptions: number | null
  redemption_count: number
  max_redemptions_per_business: number
  is_active: boolean
  created_by: string | null
  created_at: string
  updated_at: string
}

export interface PromoCouponBenefitSnapshot {
  code: string
  benefit_type: PromoCouponBenefitType
  benefit_amount: number
  duration_months: number
  name: string
}

export interface AppliedCheckoutBenefit {
  source: 'coupon' | 'none'
  /** Preço mensal cobrado no Asaas durante o benefício (BRL). */
  effectiveMonthlyBrl: number
  /** Preço cheio do plano (BRL). */
  fullMonthlyBrl: number
  /** Meses de benefício restantes (inclui ciclo atual). */
  benefitMonths: number
  /** Descrição para UI / Asaas. */
  label: string
  /** Cupom resgatado (quando source = coupon). */
  coupon?: PromoCouponRow
  /** Percentual Asaas discount (cupom percent_off no 1º ciclo). */
  asaasDiscountPercent?: number
  /** Adia primeira cobrança (legado — meses grátis usam skipAsaasCheckout). */
  nextDueDate?: string
  /** Meses grátis: ativa plano internamente, sem Asaas no checkout. */
  skipAsaasCheckout?: boolean
  /** Economia total estimada em BRL. */
  totalSavingsBrl: number
  /** Economia no 1º ciclo em BRL. */
  firstCycleSavingsBrl: number
}

export function normalizePromoCouponCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '')
}
