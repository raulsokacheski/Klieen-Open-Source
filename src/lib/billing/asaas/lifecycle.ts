import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'
import { isPostgresAuthEnabled } from '@/lib/auth/postgres-auth'
import { createAdminClient } from '@/lib/db-client/admin'
import { isPlanSlug } from '@/lib/plans/catalog'
import type { PlanExpirationNotice, PlanSlug } from '@/lib/plans/types'
import { ASAAS_BILLING_GRACE_DAYS, parseAsaasExternalReference } from '@/lib/billing/asaas/constants'
import { pickBillingCycleEndForPaidAccess } from '@/lib/billing/asaas/billing-cycle-entitlement-logic'
import {
  resolveBillingCycleFieldsForSubscriptionPayment,
  resolveBillingCycleFieldsOnStandalonePayment,
} from '@/lib/billing/asaas/billing-cycle-anchor'
import { accessUntilFromNextDueDate } from '@/lib/billing/asaas/billing-access-until'
import { getAsaasConfig, subscriptionHasConfirmedPayment } from '@/lib/billing/asaas/client'
import { clearAsaasPendingCheckout } from '@/lib/billing/asaas/payment-expiry'
import { clearCheckoutIntent, reconcilePendingCheckoutWithAsaas } from '@/lib/billing/asaas/checkout-guard'
import { syncAsaasCustomerGroupsForPlan } from '@/lib/billing/asaas/customer'
import {
  advanceCouponRedemptionAfterPayment,
  cancelActiveCouponRedemption,
} from '@/lib/billing/promo-coupons/lifecycle'
import { PLAN_CATALOG } from '@/lib/plans/catalog'
import { shouldApplyScheduledPlanDowngrade } from '@/lib/billing/asaas/schedule-downgrade-logic'
import { TRIAL_FIELDS_CLEARED_ON_ASAAS_BILLING } from '@/lib/billing/asaas/trial-billing-state'

type AdminClient = SupabaseClient

function graceMs(): number {
  return ASAAS_BILLING_GRACE_DAYS * 24 * 60 * 60 * 1000
}

function graceExpiresFrom(start: Date): string {
  return new Date(start.getTime() + graceMs()).toISOString()
}

function isSubscriptionExpired(expiresAt: string | null | undefined): boolean {
  if (!expiresAt) return false
  return new Date(expiresAt).getTime() <= Date.now()
}

const SAO_PAULO_TZ = 'America/Sao_Paulo'

function daysUntil(iso: string): number {
  const end = new Date(iso)
  const now = new Date()
  const fmt = (d: Date) =>
    new Intl.DateTimeFormat('en-CA', {
      timeZone: SAO_PAULO_TZ,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(d)

  const endDay = fmt(end)
  const nowDay = fmt(now)
  if (endDay === nowDay) return 0

  const endMs = new Date(`${endDay}T12:00:00`).getTime()
  const nowMs = new Date(`${nowDay}T12:00:00`).getTime()
  return Math.max(0, Math.ceil((endMs - nowMs) / (24 * 60 * 60 * 1000)))
}

export async function resolveBusinessFromAsaasWebhook(input: {
  externalReference?: string | null
  subscriptionId?: string | null
}): Promise<{ businessId: string; planSlug: PlanSlug } | null> {
  const admin = createAdminClient()
  let parsed = parseAsaasExternalReference(input.externalReference)

  if (!parsed && input.subscriptionId) {
    const { data: subRow } = await admin
      .from('business_subscriptions')
      .select('business_id, plan:subscription_plans ( slug )')
      .eq('asaas_subscription_id', input.subscriptionId)
      .maybeSingle()

    if (subRow?.business_id) {
      const rawPlan = subRow.plan as { slug: string } | { slug: string }[] | null | undefined
      const planRow = Array.isArray(rawPlan) ? rawPlan[0] : rawPlan
      const slug =
        planRow?.slug && isPlanSlug(planRow.slug) && planRow.slug !== 'gratis'
          ? planRow.slug
          : 'pro'
      parsed = { businessId: subRow.business_id, planSlug: slug }
    }
  }

  if (!parsed || !isPlanSlug(parsed.planSlug)) return null
  return parsed
}

async function getGratisPlanId(admin: AdminClient): Promise<string | null> {
  const { data } = await admin.from('subscription_plans').select('id').eq('slug', 'gratis').maybeSingle()
  return data?.id ?? null
}

export async function downgradeBusinessSubscriptionToGratis(
  businessId: string,
  reason: string,
): Promise<boolean> {
  const admin = createAdminClient()
  const gratisId = await getGratisPlanId(admin)
  if (!gratisId) return false

  const now = new Date()

  await admin
    .from('businesses')
    .update({ public_page_template: 'agenda', updated_at: now.toISOString() })
    .eq('id', businessId)

  await admin
    .from('business_evolution_integrations')
    .update({ wa_enabled: false })
    .eq('business_id', businessId)

  await admin
    .from('business_subscriptions')
    .update({
      plan_id: gratisId,
      expires_at: null,
      asaas_overdue_at: null,
      asaas_billing_cancelled_at: null,
      scheduled_plan_slug: null,
      scheduled_plan_change_at: null,
      billing_cycle_start: null,
      billing_cycle_end: null,
      asaas_subscription_id: null,
      notes: reason,
      updated_at: now.toISOString(),
    })
    .eq('business_id', businessId)

  return true
}

export async function applyAsaasPaymentConfirmed(input: {
  businessId: string
  planSlug: PlanSlug
  asaasCustomerId?: string | null
  asaasSubscriptionId?: string | null
  /** Pagamento vinculado à assinatura (renovação ou 1ª cobrança da sub). */
  isSubscriptionPayment?: boolean
}): Promise<{ ok: true } | { error: string }> {
  const admin = createAdminClient()
  const { data: planRow } = await admin
    .from('subscription_plans')
    .select('id')
    .eq('slug', input.planSlug)
    .maybeSingle()

  if (!planRow?.id) return { error: 'Plan missing' }

  const { data: existingSub } = await admin
    .from('business_subscriptions')
    .select('billing_cycle_start, billing_cycle_end')
    .eq('business_id', input.businessId)
    .maybeSingle()

  let billingCycleUpdate: {
    billing_cycle_start: string | null
    billing_cycle_end: string | null
  } = {
    billing_cycle_start: existingSub?.billing_cycle_start ?? null,
    billing_cycle_end: existingSub?.billing_cycle_end ?? null,
  }

  const subscriptionId = input.asaasSubscriptionId?.trim() || null
  // Postgres deste ensaio: não busca o período na API Asaas.
  if (subscriptionId && !isPostgresAuthEnabled()) {
    if (input.isSubscriptionPayment) {
      billingCycleUpdate = await resolveBillingCycleFieldsForSubscriptionPayment(subscriptionId)
    } else {
      billingCycleUpdate = await resolveBillingCycleFieldsOnStandalonePayment({
        subscriptionId,
        existingStart: existingSub?.billing_cycle_start ?? null,
        existingEnd: existingSub?.billing_cycle_end ?? null,
      })
    }
  }

  const updated = await admin
    .from('business_subscriptions')
    .update({
      plan_id: planRow.id,
      expires_at: null,
      asaas_overdue_at: null,
      asaas_billing_cancelled_at: null,
      scheduled_plan_slug: null,
      scheduled_plan_change_at: null,
      conversion_offer_expires_at: null,
      billing_cycle_start: billingCycleUpdate.billing_cycle_start,
      billing_cycle_end: billingCycleUpdate.billing_cycle_end,
      ...TRIAL_FIELDS_CLEARED_ON_ASAAS_BILLING,
      notes: `asaas_paid_${input.planSlug}`,
      updated_at: new Date().toISOString(),
      asaas_customer_id: input.asaasCustomerId ?? undefined,
      asaas_subscription_id: input.asaasSubscriptionId ?? undefined,
    })
    .eq('business_id', input.businessId)
    .select('business_id')
    .maybeSingle()

  if (updated.error || !updated.data) {
    return { error: 'Não foi possível registrar o pagamento.' }
  }

  await clearAsaasPendingCheckout(input.businessId)
  await clearCheckoutIntent(input.businessId)
  await advanceCouponRedemptionAfterPayment(input.businessId)

  if (input.asaasCustomerId && !isPostgresAuthEnabled()) {
    await syncAsaasCustomerGroupsForPlan({
      customerId: input.asaasCustomerId,
      planSlug: input.planSlug,
    })
  }

  return { ok: true }
}

export async function applyAsaasPaymentOverdue(businessId: string): Promise<void> {
  const admin = createAdminClient()
  const now = new Date()

  const { data: sub } = await admin
    .from('business_subscriptions')
    .select('asaas_overdue_at, expires_at, plan:subscription_plans ( slug )')
    .eq('business_id', businessId)
    .maybeSingle()

  if (!sub) return
  const rawPlan = sub.plan as { slug: string } | { slug: string }[] | null | undefined
  const planRow = Array.isArray(rawPlan) ? rawPlan[0] : rawPlan
  if (!planRow?.slug || planRow.slug === 'gratis') return

  const overdueAt = sub.asaas_overdue_at ?? now.toISOString()
  const graceExpires =
    sub.expires_at && !isSubscriptionExpired(sub.expires_at)
      ? sub.expires_at
      : graceExpiresFrom(new Date(overdueAt))

  await admin
    .from('business_subscriptions')
    .update({
      asaas_overdue_at: overdueAt,
      asaas_billing_cancelled_at: null,
      expires_at: graceExpires,
      notes: 'asaas_overdue',
      updated_at: now.toISOString(),
    })
    .eq('business_id', businessId)
}

export async function applyAsaasSubscriptionCancelled(
  businessId: string,
  options?: { accessUntil?: string | null },
): Promise<void> {
  const admin = createAdminClient()
  const now = new Date()

  const { data: sub } = await admin
    .from('business_subscriptions')
    .select(
      'asaas_billing_cancelled_at, expires_at, asaas_subscription_id, billing_cycle_end, plan:subscription_plans ( slug )',
    )
    .eq('business_id', businessId)
    .maybeSingle()

  if (!sub) return
  const rawPlan = sub.plan as { slug: string } | { slug: string }[] | null | undefined
  const planRow = Array.isArray(rawPlan) ? rawPlan[0] : rawPlan
  if (!planRow?.slug || planRow.slug === 'gratis') return

  const cancelledAt = sub.asaas_billing_cancelled_at ?? now.toISOString()
  let graceExpires =
    options?.accessUntil ??
    (sub.expires_at && !isSubscriptionExpired(sub.expires_at)
      ? sub.expires_at
      : graceExpiresFrom(new Date(cancelledAt)))

  const paidPeriodCapDay = pickBillingCycleEndForPaidAccess({
    billingCycleEnd: sub.billing_cycle_end,
    expiresAt: null,
    nextDueDate: null,
  })
  if (paidPeriodCapDay) {
    const capIso = accessUntilFromNextDueDate(paidPeriodCapDay)
    if (new Date(graceExpires).getTime() > new Date(capIso).getTime()) {
      graceExpires = capIso
    }
  }

  await admin
    .from('business_subscriptions')
    .update({
      asaas_billing_cancelled_at: cancelledAt,
      asaas_overdue_at: null,
      expires_at: graceExpires,
      asaas_subscription_id: null,
      scheduled_plan_slug: null,
      scheduled_plan_change_at: null,
      active_coupon_redemption_id: null,
      ...TRIAL_FIELDS_CLEARED_ON_ASAAS_BILLING,
      notes: 'asaas_cancelled',
      updated_at: now.toISOString(),
    })
    .eq('business_id', businessId)

  await cancelActiveCouponRedemption(businessId)
}

export async function applyAsaasSubscriptionReactivated(
  businessId: string,
  asaasSubscriptionId: string,
): Promise<void> {
  const admin = createAdminClient()
  await admin
    .from('business_subscriptions')
    .update({
      asaas_billing_cancelled_at: null,
      asaas_overdue_at: null,
      expires_at: null,
      asaas_subscription_id: asaasSubscriptionId,
      notes: 'asaas_reactivated',
      updated_at: new Date().toISOString(),
    })
    .eq('business_id', businessId)
}

export async function applyAsaasBillingDowngradeIfNeeded(businessId: string): Promise<boolean> {
  const admin = createAdminClient()

  const { data: sub } = await admin
    .from('business_subscriptions')
    .select(
      `
      expires_at,
      asaas_overdue_at,
      asaas_billing_cancelled_at,
      plan:subscription_plans ( slug )
    `,
    )
    .eq('business_id', businessId)
    .maybeSingle()

  if (!sub?.expires_at) return false
  if (!isSubscriptionExpired(sub.expires_at)) return false
  if (!sub.asaas_overdue_at && !sub.asaas_billing_cancelled_at) return false

  const rawPlan = sub.plan as { slug: string } | { slug: string }[] | null | undefined
  const planRow = Array.isArray(rawPlan) ? rawPlan[0] : rawPlan
  if (!planRow?.slug || planRow.slug === 'gratis') return false

  const reason = sub.asaas_overdue_at ? 'asaas_downgrade_overdue' : 'asaas_downgrade_cancelled'
  return downgradeBusinessSubscriptionToGratis(businessId, reason)
}

/** Aplica troca de plan_id quando o ciclo do downgrade agendado venceu. */
export async function applyScheduledPlanDowngradeIfNeeded(businessId: string): Promise<boolean> {
  const admin = createAdminClient()

  const { data: sub } = await admin
    .from('business_subscriptions')
    .select(
      `
      expires_at,
      scheduled_plan_slug,
      asaas_subscription_id,
      plan:subscription_plans ( slug )
    `,
    )
    .eq('business_id', businessId)
    .maybeSingle()

  if (!sub) return false

  const rawPlan = sub.plan as { slug: string } | { slug: string }[] | null | undefined
  const planRow = Array.isArray(rawPlan) ? rawPlan[0] : rawPlan
  const storedSlug =
    planRow?.slug && isPlanSlug(planRow.slug) ? (planRow.slug as PlanSlug) : null
  const scheduledSlug =
    sub.scheduled_plan_slug && isPlanSlug(sub.scheduled_plan_slug)
      ? (sub.scheduled_plan_slug as PlanSlug)
      : null

  if (
    !shouldApplyScheduledPlanDowngrade({
      scheduledPlanSlug: scheduledSlug,
      expiresAt: sub.expires_at,
      storedPlanSlug: storedSlug,
    })
  ) {
    return false
  }

  if (!scheduledSlug) return false

  const { data: targetPlan } = await admin
    .from('subscription_plans')
    .select('id')
    .eq('slug', scheduledSlug)
    .maybeSingle()

  if (!targetPlan?.id) return false

  const now = new Date().toISOString()

  await admin
    .from('business_subscriptions')
    .update({
      plan_id: targetPlan.id,
      scheduled_plan_slug: null,
      scheduled_plan_change_at: null,
      notes: 'asaas_downgrade_scheduled_applied',
      updated_at: now,
    })
    .eq('business_id', businessId)

  if (sub.asaas_subscription_id && getAsaasConfig()) {
    const hasPaid = await subscriptionHasConfirmedPayment(sub.asaas_subscription_id)
    if (hasPaid) {
      await admin
        .from('business_subscriptions')
        .update({
          expires_at: null,
          asaas_overdue_at: null,
          updated_at: now,
        })
        .eq('business_id', businessId)
    }
  }

  return true
}

/** Limpa flags Asaas obsoletas quando o plano armazenado já é Grátis (ex.: override pelo admin). */
export async function reconcileStaleAsaasBillingFlags(businessId: string): Promise<void> {
  const admin = createAdminClient()
  const { data: sub } = await admin
    .from('business_subscriptions')
    .select(
      `
      asaas_billing_cancelled_at,
      asaas_overdue_at,
      asaas_pending_checkout_at,
      asaas_subscription_id,
      asaas_customer_id,
      asaas_checkout_plan_slug,
      scheduled_plan_slug,
      scheduled_plan_change_at,
      billing_cycle_start,
      billing_cycle_end,
      expires_at,
      plan:subscription_plans ( slug )
    `,
    )
    .eq('business_id', businessId)
    .maybeSingle()

  if (!sub) return

  const rawPlan = sub.plan as { slug: string } | { slug: string }[] | null | undefined
  const planRow = Array.isArray(rawPlan) ? rawPlan[0] : rawPlan
  if (!planRow?.slug || planRow.slug !== 'gratis') return

  if (sub.asaas_pending_checkout_at && getAsaasConfig()) {
    await reconcilePendingCheckoutWithAsaas(businessId)
    return
  }

  if (sub.asaas_subscription_id && getAsaasConfig()) {
    const hasPaid = await subscriptionHasConfirmedPayment(sub.asaas_subscription_id)
    if (!hasPaid) return
  }

  const hasStaleFlags = Boolean(
    sub.asaas_billing_cancelled_at ||
      sub.asaas_overdue_at ||
      sub.asaas_pending_checkout_at ||
      sub.asaas_subscription_id ||
      sub.asaas_customer_id ||
      sub.asaas_checkout_plan_slug ||
      sub.scheduled_plan_slug ||
      sub.scheduled_plan_change_at ||
      sub.billing_cycle_start ||
      sub.billing_cycle_end ||
      sub.expires_at,
  )
  if (!hasStaleFlags) return

  await admin
    .from('business_subscriptions')
    .update({
      asaas_billing_cancelled_at: null,
      asaas_overdue_at: null,
      asaas_pending_checkout_at: null,
      asaas_subscription_id: null,
      asaas_customer_id: null,
      asaas_checkout_plan_slug: null,
      scheduled_plan_slug: null,
      scheduled_plan_change_at: null,
      billing_cycle_start: null,
      billing_cycle_end: null,
      expires_at: null,
      updated_at: new Date().toISOString(),
    })
    .eq('business_id', businessId)
}

export function buildAsaasBillingNotice(input: {
  storedPlanSlug: PlanSlug
  storedPlanName: string
  expiresAt: string | null
  asaasOverdueAt: string | null
  asaasBillingCancelledAt: string | null
  scheduledPlanSlug?: PlanSlug | null
}): PlanExpirationNotice | null {
  if (input.storedPlanSlug === 'gratis') return null
  if (!input.expiresAt || isSubscriptionExpired(input.expiresAt)) return null

  const daysLeft = daysUntil(input.expiresAt)

  if (input.asaasOverdueAt) {
    return {
      daysLeft,
      expiresAt: input.expiresAt,
      planName: input.storedPlanName,
      planSlug: input.storedPlanSlug,
      reason: 'asaas_overdue',
    }
  }

  if (input.asaasBillingCancelledAt) {
    return {
      daysLeft,
      expiresAt: input.expiresAt,
      planName: input.storedPlanName,
      planSlug: input.storedPlanSlug,
      reason: 'asaas_cancelled',
    }
  }

  if (input.scheduledPlanSlug && input.scheduledPlanSlug !== input.storedPlanSlug) {
    const scheduledPlanName = PLAN_CATALOG[input.scheduledPlanSlug].name
    return {
      daysLeft,
      expiresAt: input.expiresAt,
      planName: input.storedPlanName,
      planSlug: input.storedPlanSlug,
      reason: 'asaas_downgrade_scheduled',
      scheduledPlanSlug: input.scheduledPlanSlug,
      scheduledPlanName,
    }
  }

  return null
}

export async function getAsaasBillingNoticeForBusiness(
  businessId: string,
): Promise<PlanExpirationNotice | null> {
  const admin = createAdminClient()
  const { data } = await admin
    .from('business_subscriptions')
    .select(
      `
      expires_at,
      asaas_overdue_at,
      asaas_billing_cancelled_at,
      scheduled_plan_slug,
      plan:subscription_plans ( slug, name )
    `,
    )
    .eq('business_id', businessId)
    .maybeSingle()

  if (!data?.plan) return null
  const rawPlan = data.plan as { slug: string; name: string } | { slug: string; name: string }[] | null
  const planRow = Array.isArray(rawPlan) ? rawPlan[0] : rawPlan
  if (!planRow?.slug || !isPlanSlug(planRow.slug)) return null

  const scheduledPlanSlug =
    data.scheduled_plan_slug && isPlanSlug(data.scheduled_plan_slug)
      ? data.scheduled_plan_slug
      : null

  return buildAsaasBillingNotice({
    storedPlanSlug: planRow.slug,
    storedPlanName: planRow.name,
    expiresAt: data.expires_at,
    asaasOverdueAt: data.asaas_overdue_at,
    asaasBillingCancelledAt: data.asaas_billing_cancelled_at,
    scheduledPlanSlug,
  })
}
