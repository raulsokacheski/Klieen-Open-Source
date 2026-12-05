import 'server-only'

import { createAdminClient } from '@/lib/db-client/admin'
import { createClient } from '@/lib/db-client/server'
import { isAsaasBillablePlan, parseAsaasExternalReference } from '@/lib/billing/asaas/constants'
import {
  getAsaasSubscription,
  listAsaasCustomerPayments,
  subscriptionHasConfirmedPayment,
} from '@/lib/billing/asaas/client'
import {
  formatAsaasPaymentStatus,
  isPendingPaymentStatus,
} from '@/lib/billing/asaas/payment-labels'
import {
  formatPaymentDescriptionForDisplay,
  isAutoBillingType,
  isPaymentDueOnOrBeforeToday,
  paymentRequiresManualPayAction,
  shouldShowPaymentInBillingHistory,
} from '@/lib/billing/asaas/payment-visibility'
import { resolvePlanMonthlyPriceBrl } from '@/lib/billing/asaas/proration'
import { reconcileAsaasBillingWithRemote } from '@/lib/billing/asaas/checkout-guard'
import { accessUntilFromNextDueDate } from '@/lib/billing/asaas/billing-access-until'
import { pickBillingCycleEndForPaidAccess } from '@/lib/billing/asaas/billing-cycle-entitlement-logic'
import {
  computeCheckoutHoursLeft,
  computeCheckoutPaymentExpiresAt,
} from '@/lib/billing/asaas/payment-expiry'
import { isPlanSlug, PLAN_CATALOG } from '@/lib/plans/catalog'
import type { PlanSlug } from '@/lib/plans/types'

import type { BillingPaymentRow } from '@/lib/billing/asaas/billing-payment-types'

export type { BillingPaymentRow } from '@/lib/billing/asaas/billing-payment-types'

export type BusinessBillingOverview = {
  configured: boolean
  asaasCustomerId: string | null
  asaasSubscriptionId: string | null
  subscriptionStatus: string | null
  nextDueDate: string | null
  nextDueDateLabel: string | null
  monthlyValueLabel: string | null
  billingCancelledAt: string | null
  billingCancelledLabel: string | null
  overdueAt: string | null
  overdueAtLabel: string | null
  expiresAt: string | null
  expiresAtLabel: string | null
  pendingPaymentContext: 'checkout' | 'renewal' | null
  pendingResumePlanSlug: PlanSlug | null
  pendingCheckoutExpiresAt: string | null
  pendingCheckoutExpiresAtLabel: string | null
  pendingCheckoutHoursLeft: number | null
  canRevertCancellation: boolean
  scheduledPlanSlug: PlanSlug | null
  scheduledPlanName: string | null
  scheduledPlanChangeLabel: string | null
  canRevertScheduledDowngrade: boolean
  payments: BillingPaymentRow[]
  paymentsError: string | null
}

function paymentBelongsToBusiness(externalReference: string | null, businessId: string): boolean {
  if (!externalReference) return true
  if (externalReference === businessId) return true
  const parsed = parseAsaasExternalReference(externalReference)
  return parsed?.businessId === businessId
}

function formatLongDate(iso: string | null | undefined): string | null {
  if (!iso) return null
  const normalized = iso.length === 10 ? `${iso}T12:00:00` : iso
  const date = new Date(normalized)
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleDateString('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  })
}

function mapPaymentRow(
  row: Awaited<ReturnType<typeof listAsaasCustomerPayments>>[number],
  isCheckoutFlow: boolean,
): BillingPaymentRow {
  const isPending = isPendingPaymentStatus(row.status)
  const isFutureRenewal =
    isPending &&
    isAutoBillingType(row.billingType) &&
    !isCheckoutFlow &&
    !isPaymentDueOnOrBeforeToday(row.dueDate)

  const statusLabel =
    row.status === 'PENDING' && isAutoBillingType(row.billingType)
      ? isFutureRenewal
        ? 'Renovação agendada'
        : 'Pagamento em processamento'
      : formatAsaasPaymentStatus(row.status)
  const canCancel =
    isPending &&
    (isCheckoutFlow || !isAutoBillingType(row.billingType))

  const description = formatPaymentDescriptionForDisplay(row.description)

  return {
    id: row.id,
    valueLabel: row.value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }),
    status: row.status,
    statusLabel,
    dueDateLabel: formatLongDate(row.dueDate),
    paymentDateLabel: formatLongDate(row.paymentDate ?? row.dueDate),
    description,
    isPending,
    canCancel,
    occurredAt: row.paymentDate ?? row.dueDate ?? null,
  }
}

function buildCancellationHistoryRow(
  businessId: string,
  cancelledAt: string,
  planName: string,
): BillingPaymentRow {
  return {
    id: `subscription-cancelled:${businessId}`,
    valueLabel: '—',
    status: 'SUBSCRIPTION_CANCELLED',
    statusLabel: 'Cancelado',
    dueDateLabel: null,
    paymentDateLabel: formatLongDate(cancelledAt),
    description: `Cancelamento da assinatura — ${planName}`,
    isPending: false,
    canCancel: false,
    occurredAt: cancelledAt,
  }
}

import { mergeBillingEventRowsIntoPaymentHistory } from '@/lib/billing/asaas/billing-history-events-logic'
import type { FreeMonthsCouponRedemptionHistoryInput } from '@/lib/billing/asaas/billing-history-events-logic'
import type { PromoCouponBenefitSnapshot } from '@/lib/billing/promo-coupons/types'

function paymentVisibleInHistory(
  row: Awaited<ReturnType<typeof listAsaasCustomerPayments>>[number],
  isCheckoutFlow: boolean,
): boolean {
  return shouldShowPaymentInBillingHistory({
    status: row.status,
    dueDate: row.dueDate,
    billingType: row.billingType,
    isCheckoutFlow,
  })
}

function resolveEffectiveExpiresAt(input: {
  expiresAt: string | null | undefined
  billingCancelledAt: string | null | undefined
  billingCycleEnd: string | null | undefined
}): string | null {
  if (!input.expiresAt) return null
  if (!input.billingCancelledAt) return input.expiresAt

  const paidDay = pickBillingCycleEndForPaidAccess({
    billingCycleEnd: input.billingCycleEnd,
    expiresAt: input.expiresAt,
    nextDueDate: null,
  })
  if (!paidDay) return input.expiresAt

  const capped = accessUntilFromNextDueDate(paidDay)
  return new Date(capped).getTime() < new Date(input.expiresAt).getTime()
    ? capped
    : input.expiresAt
}

export async function getBusinessBillingOverview(
  businessId: string,
  options?: { paymentLimit?: number },
): Promise<BusinessBillingOverview | null> {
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

  if (getAsaasConfigSafe()) {
    await reconcileAsaasBillingWithRemote(businessId)
  }

  const { data: subRow } = await admin
    .from('business_subscriptions')
    .select(
      `
      asaas_customer_id,
      asaas_subscription_id,
      asaas_billing_cancelled_at,
      asaas_overdue_at,
      asaas_pending_checkout_at,
      asaas_checkout_plan_slug,
      scheduled_plan_slug,
      scheduled_plan_change_at,
      expires_at,
      billing_cycle_end,
      plan:subscription_plans ( slug )
    `,
    )
    .eq('business_id', businessId)
    .maybeSingle()

  const rawPlan = subRow?.plan as { slug: string } | { slug: string }[] | null | undefined
  const planRow = Array.isArray(rawPlan) ? rawPlan[0] : rawPlan
  const planSlug = planRow?.slug && isPlanSlug(planRow.slug) ? planRow.slug : null
  const checkoutPlanSlug =
    subRow?.asaas_checkout_plan_slug && isPlanSlug(subRow.asaas_checkout_plan_slug)
      ? subRow.asaas_checkout_plan_slug
      : null

  const isCheckoutFlow = Boolean(subRow?.asaas_pending_checkout_at)
  const pendingCheckoutExpiresAt = computeCheckoutPaymentExpiresAt(subRow?.asaas_pending_checkout_at)
  const pendingCheckoutHoursLeft = computeCheckoutHoursLeft(subRow?.asaas_pending_checkout_at)

  const billingCancelledAt =
    planSlug === 'gratis' ? null : (subRow?.asaas_billing_cancelled_at ?? null)
  const overdueAt = planSlug === 'gratis' ? null : (subRow?.asaas_overdue_at ?? null)
  const planName = planSlug ? PLAN_CATALOG[planSlug].name : null
  const effectiveExpiresAt = resolveEffectiveExpiresAt({
    expiresAt: subRow?.expires_at,
    billingCancelledAt,
    billingCycleEnd: subRow?.billing_cycle_end,
  })

  const canRevertCancellation = Boolean(
    planSlug &&
      planSlug !== 'gratis' &&
      subRow?.asaas_billing_cancelled_at &&
      effectiveExpiresAt &&
      new Date(effectiveExpiresAt).getTime() > Date.now() &&
      subRow?.asaas_customer_id &&
      isAsaasBillablePlan(planSlug) &&
      !subRow?.scheduled_plan_slug,
  )

  const scheduledPlanSlug =
    subRow?.scheduled_plan_slug && isPlanSlug(subRow.scheduled_plan_slug)
      ? subRow.scheduled_plan_slug
      : null
  const scheduledPlanName = scheduledPlanSlug ? PLAN_CATALOG[scheduledPlanSlug].name : null
  const scheduledPlanChangeLabel = formatLongDate(subRow?.scheduled_plan_change_at)
  const canRevertScheduledDowngrade = Boolean(
    scheduledPlanSlug &&
      planSlug &&
      planSlug !== 'gratis' &&
      effectiveExpiresAt &&
      new Date(effectiveExpiresAt).getTime() > Date.now() &&
      subRow?.asaas_customer_id &&
      isAsaasBillablePlan(planSlug),
  )

  const freeMonthsCouponRedemptions = await loadFreeMonthsCouponRedemptionsForHistory(admin, businessId)

  const billingEventContext = {
    businessId,
    billingCancelledAt,
    planName,
    scheduledPlanSlug,
    scheduledPlanName,
    scheduledPlanChangeAt: subRow?.scheduled_plan_change_at ?? null,
    accessUntilLabel: formatLongDate(effectiveExpiresAt),
    freeMonthsCouponRedemptions,
  }

  const empty: BusinessBillingOverview = {
    configured: Boolean(process.env.ASAAS_API_KEY?.trim()),
    asaasCustomerId: subRow?.asaas_customer_id ?? null,
    asaasSubscriptionId: subRow?.asaas_subscription_id ?? null,
    subscriptionStatus: null,
    nextDueDate: null,
    nextDueDateLabel: null,
    monthlyValueLabel: planSlug ? resolvePlanMonthlyPriceBrl(planSlug).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' }) : null,
    billingCancelledAt,
    billingCancelledLabel: formatLongDate(billingCancelledAt),
    overdueAt,
    overdueAtLabel: formatLongDate(overdueAt),
    expiresAt: effectiveExpiresAt,
    expiresAtLabel: formatLongDate(effectiveExpiresAt),
    pendingPaymentContext: null,
    pendingResumePlanSlug: null,
    pendingCheckoutExpiresAt,
    pendingCheckoutExpiresAtLabel: formatLongDate(pendingCheckoutExpiresAt),
    pendingCheckoutHoursLeft,
    canRevertCancellation,
    scheduledPlanSlug,
    scheduledPlanName,
    scheduledPlanChangeLabel,
    canRevertScheduledDowngrade,
    payments: [],
    paymentsError: null,
  }

  if (!subRow?.asaas_customer_id) {
    return {
      ...empty,
      payments: mergePaymentsWithBillingEvents(empty.payments, billingEventContext),
    }
  }

  let subscriptionStatus: string | null = null
  let nextDueDate: string | null = null

  if (subRow.asaas_subscription_id) {
    const asaasSub = await getAsaasSubscription(subRow.asaas_subscription_id)
    subscriptionStatus = asaasSub?.status ?? null
    nextDueDate = asaasSub?.nextDueDate ?? null
  }

  let payments: BillingPaymentRow[] = []
  let paymentsError: string | null = null
  let rawPayments: Awaited<ReturnType<typeof listAsaasCustomerPayments>> = []

  if (getAsaasConfigSafe()) {
    const paymentLimit = options?.paymentLimit ?? 24
    rawPayments = await listAsaasCustomerPayments(subRow.asaas_customer_id, paymentLimit)
    payments = rawPayments
      .filter((p) => paymentBelongsToBusiness(p.externalReference, businessId))
      .filter((p) => paymentVisibleInHistory(p, isCheckoutFlow))
      .map((p) => mapPaymentRow(p, isCheckoutFlow))

    if (payments.length === 0 && rawPayments.length > 0) {
      payments = rawPayments
        .filter((p) => paymentVisibleInHistory(p, isCheckoutFlow))
        .map((p) => mapPaymentRow(p, isCheckoutFlow))
    }
  } else {
    paymentsError = 'Histórico indisponível no momento.'
  }

  const scopedRawPayments = rawPayments.filter((p) =>
    paymentBelongsToBusiness(p.externalReference, businessId),
  )
  const paymentsForPending = scopedRawPayments.length > 0 ? scopedRawPayments : rawPayments

  const { pendingPaymentContext, pendingResumePlanSlug } = await resolvePendingPaymentState({
    isCheckoutFlow,
    planSlug,
    checkoutPlanSlug,
    asaasSubscriptionId: subRow.asaas_subscription_id ?? null,
    payments: paymentsForPending,
  })

  return {
    ...empty,
    subscriptionStatus,
    nextDueDate,
    nextDueDateLabel: formatLongDate(nextDueDate),
    pendingPaymentContext,
    pendingResumePlanSlug,
    payments: mergePaymentsWithBillingEvents(payments, billingEventContext),
    paymentsError,
  }
}

function getAsaasConfigSafe(): boolean {
  return Boolean(process.env.ASAAS_API_KEY?.trim())
}

async function loadFreeMonthsCouponRedemptionsForHistory(
  admin: ReturnType<typeof createAdminClient>,
  businessId: string,
): Promise<FreeMonthsCouponRedemptionHistoryInput[]> {
  const { data } = await admin
    .from('promo_coupon_redemptions')
    .select('id, plan_slug, status, redeemed_at, benefit_snapshot')
    .eq('business_id', businessId)
    .neq('status', 'cancelled')
    .order('redeemed_at', { ascending: false })

  if (!data?.length) return []

  return data.flatMap((row) => {
    const snapshot = row.benefit_snapshot as PromoCouponBenefitSnapshot | null
    if (!snapshot || snapshot.benefit_type !== 'free_months') return []

    return [
      {
        id: row.id,
        planSlug: row.plan_slug,
        status: row.status as FreeMonthsCouponRedemptionHistoryInput['status'],
        redeemedAt: row.redeemed_at,
        snapshot,
      },
    ]
  })
}

function mergePaymentsWithBillingEvents(
  payments: BillingPaymentRow[],
  input: {
    businessId: string
    billingCancelledAt: string | null
    planName: string | null
    scheduledPlanSlug: PlanSlug | null
    scheduledPlanName: string | null
    scheduledPlanChangeAt: string | null
    accessUntilLabel: string | null
    freeMonthsCouponRedemptions: FreeMonthsCouponRedemptionHistoryInput[]
  },
): BillingPaymentRow[] {
  return mergeBillingEventRowsIntoPaymentHistory(payments, {
    businessId: input.businessId,
    billingCancelledAt: input.billingCancelledAt,
    planName: input.planName,
    scheduledPlanSlug: input.scheduledPlanSlug,
    scheduledPlanName: input.scheduledPlanName,
    scheduledPlanChangeAt: input.scheduledPlanChangeAt,
    accessUntilLabel: input.accessUntilLabel,
    formatLongDate,
    buildCancellationRow: buildCancellationHistoryRow,
    freeMonthsCouponRedemptions: input.freeMonthsCouponRedemptions,
  })
}

/** Primeiro pagamento vs renovação; define plano para retomar checkout transparente. */
async function resolvePendingPaymentState(input: {
  isCheckoutFlow: boolean
  planSlug: PlanSlug | null
  checkoutPlanSlug: PlanSlug | null
  asaasSubscriptionId: string | null
  payments: Awaited<ReturnType<typeof listAsaasCustomerPayments>>
}): Promise<{
  pendingPaymentContext: 'checkout' | 'renewal' | null
  pendingResumePlanSlug: PlanSlug | null
}> {
  const hasPendingManualPayment = input.payments.some((payment) =>
    paymentRequiresManualPayAction({
      status: payment.status,
      dueDate: payment.dueDate,
      billingType: payment.billingType,
      isCheckoutFlow: input.isCheckoutFlow,
    }),
  )

  if (!hasPendingManualPayment && !input.isCheckoutFlow) {
    return { pendingPaymentContext: null, pendingResumePlanSlug: null }
  }

  if (!input.asaasSubscriptionId || !getAsaasConfigSafe()) {
    if (input.isCheckoutFlow && input.checkoutPlanSlug) {
      return { pendingPaymentContext: 'checkout', pendingResumePlanSlug: input.checkoutPlanSlug }
    }
    return { pendingPaymentContext: null, pendingResumePlanSlug: null }
  }

  const hasConfirmedPayment = await subscriptionHasConfirmedPayment(input.asaasSubscriptionId)
  const context: 'checkout' | 'renewal' = hasConfirmedPayment ? 'renewal' : 'checkout'

  const resumeFromPayment = input.payments
    .map((payment) => parseAsaasExternalReference(payment.externalReference)?.planSlug)
    .find((slug): slug is PlanSlug => Boolean(slug && isPlanSlug(slug)))

  const resumePlanSlug =
    context === 'checkout'
      ? (input.checkoutPlanSlug ?? resumeFromPayment ?? null)
      : (input.planSlug && input.planSlug !== 'gratis'
          ? input.planSlug
          : (resumeFromPayment ?? input.checkoutPlanSlug))

  if (!resumePlanSlug || !isAsaasBillablePlan(resumePlanSlug)) {
    return { pendingPaymentContext: null, pendingResumePlanSlug: null }
  }

  return { pendingPaymentContext: context, pendingResumePlanSlug: resumePlanSlug }
}
