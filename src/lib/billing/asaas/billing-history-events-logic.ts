import type { BillingPaymentRow } from '@/lib/billing/asaas/billing-payment-types'
import { formatCouponBenefitLabel } from '@/lib/billing/promo-coupons/labels'
import type { PromoCouponBenefitSnapshot } from '@/lib/billing/promo-coupons/types'
import { PLAN_CATALOG, isPlanSlug } from '@/lib/plans/catalog'
import type { PlanSlug } from '@/lib/plans/types'

export type FreeMonthsCouponRedemptionHistoryInput = {
  id: string
  planSlug: string
  status: 'active' | 'completed' | 'cancelled'
  redeemedAt: string
  snapshot: PromoCouponBenefitSnapshot
}

export function buildScheduledDowngradeHistoryRow(input: {
  businessId: string
  scheduledAt: string
  currentPlanName: string
  targetPlanName: string
  targetValueLabel: string
  accessUntilLabel: string | null
  formatLongDate: (iso: string | null | undefined) => string | null
}): BillingPaymentRow {
  const accessSuffix = input.accessUntilLabel
    ? ` (a partir de ${input.accessUntilLabel})`
    : ''

  return {
    id: `downgrade-scheduled:${input.businessId}`,
    valueLabel: input.targetValueLabel,
    status: 'DOWNGRADE_SCHEDULED',
    statusLabel: 'Downgrade agendado',
    dueDateLabel: input.accessUntilLabel,
    paymentDateLabel: input.formatLongDate(input.scheduledAt),
    description: `Downgrade agendado — ${input.currentPlanName} → ${input.targetPlanName}${accessSuffix}`,
    isPending: false,
    canCancel: false,
    occurredAt: input.scheduledAt,
  }
}

export function paymentRepresentsScheduledDowngrade(row: BillingPaymentRow): boolean {
  return /downgrade agendado/i.test(row.description ?? '')
}

export function buildFreeMonthsCouponHistoryRow(
  redemption: FreeMonthsCouponRedemptionHistoryInput,
  formatLongDate: (iso: string | null | undefined) => string | null,
): BillingPaymentRow {
  const planName = isPlanSlug(redemption.planSlug)
    ? PLAN_CATALOG[redemption.planSlug].name
    : redemption.planSlug
  const benefitLabel = formatCouponBenefitLabel({
    benefit_type: 'free_months',
    benefit_amount: redemption.snapshot.benefit_amount,
    duration_months: redemption.snapshot.duration_months,
  })

  const statusLabel =
    redemption.status === 'active'
      ? 'Período grátis'
      : redemption.status === 'completed'
        ? 'Concluído'
        : 'Cancelado'

  return {
    id: `coupon-free-months:${redemption.id}`,
    valueLabel: 'R$ 0,00',
    status: 'COUPON_FREE_MONTHS',
    statusLabel,
    dueDateLabel: null,
    paymentDateLabel: formatLongDate(redemption.redeemedAt),
    description: `Cupom ${redemption.snapshot.code} — ${benefitLabel} — Plano ${planName}`,
    isPending: false,
    canCancel: false,
    occurredAt: redemption.redeemedAt,
  }
}

export function sortBillingHistoryByDateDesc(rows: BillingPaymentRow[]): BillingPaymentRow[] {
  const eventPriority = (status: string): number => {
    if (status === 'SUBSCRIPTION_CANCELLED') return 2
    if (status === 'DOWNGRADE_SCHEDULED') return 1
    return 0
  }

  return [...rows].sort((a, b) => {
    const timeA = a.occurredAt ? new Date(a.occurredAt).getTime() : 0
    const timeB = b.occurredAt ? new Date(b.occurredAt).getTime() : 0
    if (timeB !== timeA) return timeB - timeA
    return eventPriority(b.status) - eventPriority(a.status)
  })
}

export function mergeBillingEventRowsIntoPaymentHistory(
  payments: BillingPaymentRow[],
  input: {
    businessId: string
    billingCancelledAt: string | null
    planName: string | null
    scheduledPlanSlug: PlanSlug | null
    scheduledPlanName: string | null
    scheduledPlanChangeAt: string | null
    accessUntilLabel: string | null
    formatLongDate: (iso: string | null | undefined) => string | null
    buildCancellationRow?: (
      businessId: string,
      cancelledAt: string,
      planName: string,
    ) => BillingPaymentRow
    freeMonthsCouponRedemptions?: FreeMonthsCouponRedemptionHistoryInput[]
  },
): BillingPaymentRow[] {
  let merged = [...payments]

  if (input.billingCancelledAt && input.planName && input.buildCancellationRow) {
    const cancellationRow = input.buildCancellationRow(
      input.businessId,
      input.billingCancelledAt,
      input.planName,
    )

    if (!merged.some((row) => row.id === cancellationRow.id)) {
      merged.push(cancellationRow)
    }
  }

  if (
    input.scheduledPlanSlug &&
    input.planName &&
    input.scheduledPlanName &&
    input.scheduledPlanChangeAt &&
    !merged.some((row) => row.id === `downgrade-scheduled:${input.businessId}`) &&
    !merged.some(paymentRepresentsScheduledDowngrade)
  ) {
    const targetValueLabel = (PLAN_CATALOG[input.scheduledPlanSlug].priceCents / 100).toLocaleString(
      'pt-BR',
      { style: 'currency', currency: 'BRL' },
    )

    merged.push(
      buildScheduledDowngradeHistoryRow({
        businessId: input.businessId,
        scheduledAt: input.scheduledPlanChangeAt,
        currentPlanName: input.planName,
        targetPlanName: input.scheduledPlanName,
        targetValueLabel,
        accessUntilLabel: input.accessUntilLabel,
        formatLongDate: input.formatLongDate,
      }),
    )
  }

  for (const redemption of input.freeMonthsCouponRedemptions ?? []) {
    const row = buildFreeMonthsCouponHistoryRow(redemption, input.formatLongDate)
    if (!merged.some((existing) => existing.id === row.id)) {
      merged.push(row)
    }
  }

  return sortBillingHistoryByDateDesc(merged)
}
