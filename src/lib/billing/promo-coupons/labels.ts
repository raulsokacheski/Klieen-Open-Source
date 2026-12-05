import type { PromoCouponRow } from './types'

export function formatCouponBenefitLabel(
  coupon: Pick<PromoCouponRow, 'benefit_type' | 'benefit_amount' | 'duration_months'>,
): string {
  if (coupon.benefit_type === 'free_months') {
    return coupon.duration_months === 1 ? '1 Mês Grátis' : `${coupon.duration_months} Meses Grátis`
  }
  if (coupon.benefit_type === 'percent_off') {
    return `${coupon.benefit_amount}% de Desconto`
  }
  const fixed = (coupon.benefit_amount / 100).toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  })
  return `${fixed} de Desconto`
}
