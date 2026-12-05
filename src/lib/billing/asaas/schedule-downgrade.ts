'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/db-client/admin'
import { createClient } from '@/lib/db-client/server'
import {
  buildAsaasExternalReference,
  isAsaasBillablePlan,
  isPlanAvailableForCheckout,
  type AsaasRecurringBillingType,
} from '@/lib/billing/asaas/constants'
import {
  createAsaasSubscription,
  deleteAsaasSubscription,
  getAsaasSubscription,
  getSubscriptionBillingPeriod,
} from '@/lib/billing/asaas/client'
import { accessUntilFromNextDueDate } from '@/lib/billing/asaas/billing-access-until'
import { pickBillingCycleEndForDowngrade } from '@/lib/billing/asaas/billing-cycle-anchor'
import { resolveBillingCycleEntitlement } from '@/lib/billing/asaas/billing-cycle-entitlement'
import { mapAsaasBillingTypeToMethod } from '@/lib/billing/asaas/checkout-guard-logic'
import { clearAsaasPendingCheckout } from '@/lib/billing/asaas/payment-expiry'
import { clearCheckoutIntent } from '@/lib/billing/asaas/checkout-guard'
import { cancelActiveCouponRedemption } from '@/lib/billing/promo-coupons/lifecycle'
import { resolvePlanMonthlyPriceBrl } from '@/lib/billing/asaas/proration'
import { withKlieenBillingMerchant } from '@/lib/billing/klieen-billing-disclosure'
import { expireAsaasPendingCheckoutIfNeeded } from '@/lib/billing/asaas/payment-expiry'
import { isPlanDowngrade, isPlanSlug, PLAN_CATALOG } from '@/lib/plans/catalog'
import type { PlanSlug } from '@/lib/plans/types'

export type ScheduleDowngradeResult =
  | {
      success: true
      accessUntil: string
      currentPlanName: string
      targetPlanName: string
    }
  | { error: string }

export type PlanDowngradeCheckoutPreview =
  | {
      isDowngrade: true
      currentPlanSlug: PlanSlug
      currentPlanName: string
      accessUntil: string
    }
  | { isDowngrade: false }
  | {
      isDowngrade: false
      alreadyScheduled: true
      scheduledPlanSlug: PlanSlug
      scheduledPlanName: string
      accessUntil: string
      currentPlanName: string
    }
  | {
      isDowngrade: false
      conflictingScheduled: true
      scheduledPlanSlug: PlanSlug
      scheduledPlanName: string
      currentPlanName: string
    }

function formatDateInSaoPaulo(iso: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date(iso))
}

function resolveInheritedBillingType(
  billingType: string | null | undefined,
): AsaasRecurringBillingType | undefined {
  const mapped = mapAsaasBillingTypeToMethod(billingType)
  return mapped ?? undefined
}

export async function getPlanDowngradeCheckoutPreview(
  businessId: string,
  targetPlanSlug: PlanSlug,
): Promise<PlanDowngradeCheckoutPreview | null> {
  if (!isAsaasBillablePlan(targetPlanSlug)) return { isDowngrade: false }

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

  const { data: sub } = await admin
    .from('business_subscriptions')
    .select(
      `
      asaas_subscription_id,
      asaas_customer_id,
      asaas_billing_cancelled_at,
      scheduled_plan_slug,
      expires_at,
      billing_cycle_start,
      billing_cycle_end,
      plan:subscription_plans ( slug, name )
    `,
    )
    .eq('business_id', businessId)
    .maybeSingle()

  if (!sub) return { isDowngrade: false }

  const rawPlan = sub.plan as { slug: string; name: string } | { slug: string; name: string }[] | null
  const planRow = Array.isArray(rawPlan) ? rawPlan[0] : rawPlan
  if (!planRow?.slug || !isPlanSlug(planRow.slug) || planRow.slug === 'gratis') {
    return { isDowngrade: false }
  }

  const currentSlug = planRow.slug as PlanSlug

  if (sub.scheduled_plan_slug && isPlanSlug(sub.scheduled_plan_slug)) {
    const scheduledSlug = sub.scheduled_plan_slug as PlanSlug
    if (scheduledSlug === targetPlanSlug && sub.expires_at) {
      return {
        isDowngrade: false,
        alreadyScheduled: true,
        scheduledPlanSlug: scheduledSlug,
        scheduledPlanName: PLAN_CATALOG[scheduledSlug].name,
        accessUntil: sub.expires_at,
        currentPlanName: planRow.name,
      }
    }
    if (isPlanDowngrade(currentSlug, targetPlanSlug)) {
      return {
        isDowngrade: false,
        conflictingScheduled: true,
        scheduledPlanSlug: scheduledSlug,
        scheduledPlanName: PLAN_CATALOG[scheduledSlug].name,
        currentPlanName: planRow.name,
      }
    }
  }

  if (!isPlanDowngrade(currentSlug, targetPlanSlug)) return { isDowngrade: false }
  if (sub.asaas_billing_cancelled_at) return { isDowngrade: false }
  if (!sub.asaas_subscription_id) return { isDowngrade: false }

  const existing = await getAsaasSubscription(sub.asaas_subscription_id)
  if (!existing || existing.deleted || existing.status === 'INACTIVE') {
    return { isDowngrade: false }
  }

  const entitlement = await resolveBillingCycleEntitlement({
    businessId,
    subscriptionId: sub.asaas_subscription_id,
    asaasCustomerId: sub.asaas_customer_id ?? null,
    storedPlanSlug: currentSlug,
    billingCycleStart: sub.billing_cycle_start,
    billingCycleEnd: sub.billing_cycle_end,
  })
  if (!entitlement.eligible) return { isDowngrade: false }

  const period = await getSubscriptionBillingPeriod(sub.asaas_subscription_id)
  const cycleEndDay = pickBillingCycleEndForDowngrade({
    billingCycleEnd: entitlement.cycleEnd ?? sub.billing_cycle_end,
    nextDueDate: existing.nextDueDate,
    billingPeriodCycleEnd: period?.cycleEnd,
  })
  if (!cycleEndDay) return { isDowngrade: false }

  return {
    isDowngrade: true,
    currentPlanSlug: currentSlug,
    currentPlanName: planRow.name,
    accessUntil: accessUntilFromNextDueDate(cycleEndDay),
  }
}

export async function scheduleBusinessPlanDowngrade(
  businessId: string,
  targetPlanSlug: PlanSlug,
): Promise<ScheduleDowngradeResult> {
  if (!isAsaasBillablePlan(targetPlanSlug)) {
    return { error: 'Este plano não está disponível para assinatura online.' }
  }
  if (!isPlanAvailableForCheckout(targetPlanSlug)) {
    return { error: 'Este plano não está mais disponível. Escolha o plano Pro.' }
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Sessão expirada.' }

  const admin = createAdminClient()
  const { data: business } = await admin
    .from('businesses')
    .select('id, name, user_id')
    .eq('id', businessId)
    .maybeSingle()

  if (!business || business.user_id !== user.id) {
    return { error: 'Sem permissão para este negócio.' }
  }

  await expireAsaasPendingCheckoutIfNeeded(businessId)

  const { data: sub } = await admin
    .from('business_subscriptions')
    .select(
      `
      asaas_customer_id,
      asaas_subscription_id,
      asaas_billing_cancelled_at,
      scheduled_plan_slug,
      expires_at,
      billing_cycle_start,
      billing_cycle_end,
      plan:subscription_plans ( slug, name )
    `,
    )
    .eq('business_id', businessId)
    .maybeSingle()

  if (!sub) return { error: 'Assinatura não encontrada.' }

  const rawPlan = sub.plan as { slug: string; name: string } | { slug: string; name: string }[] | null
  const planRow = Array.isArray(rawPlan) ? rawPlan[0] : rawPlan
  if (!planRow?.slug || !isPlanSlug(planRow.slug) || planRow.slug === 'gratis') {
    return { error: 'Este negócio já está no plano Grátis.' }
  }

  const currentSlug = planRow.slug as PlanSlug
  if (!isAsaasBillablePlan(currentSlug)) {
    return {
      error:
        'Este plano foi definido pela equipe KLIEEN. Para alterar, fale conosco pela central de ajuda.',
    }
  }

  if (!isPlanDowngrade(currentSlug, targetPlanSlug)) {
    return { error: 'Esta operação só se aplica ao reduzir para um plano pago menor.' }
  }

  if (sub.scheduled_plan_slug) {
    const scheduledName =
      isPlanSlug(sub.scheduled_plan_slug) ? PLAN_CATALOG[sub.scheduled_plan_slug].name : sub.scheduled_plan_slug
    return {
      error: `Downgrade já agendado para o plano ${scheduledName}. Cancele ou aguarde a mudança antes de solicitar outra alteração.`,
    }
  }

  if (sub.asaas_billing_cancelled_at) {
    return {
      error:
        'Há um cancelamento agendado. Reative a assinatura ou aguarde o encerramento antes de reduzir o plano.',
    }
  }

  if (!sub.asaas_subscription_id || !sub.asaas_customer_id) {
    return { error: 'Assinatura recorrente não encontrada. Fale com o suporte.' }
  }

  const existing = await getAsaasSubscription(sub.asaas_subscription_id)
  if (!existing || existing.deleted || existing.status === 'INACTIVE') {
    return { error: 'Assinatura recorrente inativa. Fale com o suporte.' }
  }

  const entitlement = await resolveBillingCycleEntitlement({
    businessId,
    subscriptionId: sub.asaas_subscription_id,
    asaasCustomerId: sub.asaas_customer_id ?? null,
    storedPlanSlug: currentSlug,
    billingCycleStart: sub.billing_cycle_start,
    billingCycleEnd: sub.billing_cycle_end,
  })
  if (!entitlement.eligible) {
    return {
      error:
        'Conclua o pagamento do plano atual antes de reduzir. Acesse Configurações → Plano.',
    }
  }

  const period = await getSubscriptionBillingPeriod(sub.asaas_subscription_id)
  const cycleEndDay = pickBillingCycleEndForDowngrade({
    billingCycleEnd: entitlement.cycleEnd ?? sub.billing_cycle_end,
    nextDueDate: existing.nextDueDate,
    billingPeriodCycleEnd: period?.cycleEnd,
  })
  if (!cycleEndDay) {
    return { error: 'Não foi possível calcular o fim do ciclo atual. Tente novamente ou fale com o suporte.' }
  }

  const accessUntil = accessUntilFromNextDueDate(cycleEndDay)
  const nextDueDate = cycleEndDay
  const previousSubscriptionId = sub.asaas_subscription_id
  const targetPlanName = PLAN_CATALOG[targetPlanSlug].name
  const monthlyValue = resolvePlanMonthlyPriceBrl(targetPlanSlug)
  const externalReference = buildAsaasExternalReference(businessId, targetPlanSlug)
  const inheritedBillingType = resolveInheritedBillingType(existing.billingType)

  const subscription = await createAsaasSubscription({
    customerId: sub.asaas_customer_id,
    value: monthlyValue,
    description: withKlieenBillingMerchant(
      `KLIEEN ${targetPlanName} — ${business.name} (downgrade agendado a partir de ${formatDateInSaoPaulo(accessUntil)})`,
    ),
    externalReference,
    nextDueDate,
    billingType: inheritedBillingType,
  })

  if ('error' in subscription) return { error: subscription.error }

  const now = new Date().toISOString()

  await admin
    .from('business_subscriptions')
    .update({
      asaas_subscription_id: subscription.id,
      updated_at: now,
    })
    .eq('business_id', businessId)

  if (previousSubscriptionId !== subscription.id) {
    const deleted = await deleteAsaasSubscription(previousSubscriptionId)
    if ('error' in deleted) {
      return {
        error:
          'Nova assinatura criada, mas não foi possível encerrar a recorrência anterior. Entre em contato com o suporte.',
      }
    }
  }

  await admin
    .from('business_subscriptions')
    .update({
      expires_at: accessUntil,
      scheduled_plan_slug: targetPlanSlug,
      scheduled_plan_change_at: now,
      billing_cycle_start: sub.billing_cycle_start ?? entitlement.cycleStart,
      billing_cycle_end: cycleEndDay,
      asaas_billing_cancelled_at: null,
      asaas_overdue_at: null,
      notes: 'asaas_downgrade_scheduled',
      updated_at: now,
    })
    .eq('business_id', businessId)

  await clearAsaasPendingCheckout(businessId)
  await clearCheckoutIntent(businessId)
  await cancelActiveCouponRedemption(businessId)

  return {
    success: true,
    accessUntil,
    currentPlanName: planRow.name,
    targetPlanName,
  }
}

export async function schedulePlanDowngradeAction(formData: FormData): Promise<void> {
  const businessId = String(formData.get('business_id') ?? '')
  const planSlugRaw = String(formData.get('plan_slug') ?? '')

  if (!businessId) {
    redirect('/settings/plano?error=' + encodeURIComponent('Negócio inválido.'))
  }

  if (!isPlanSlug(planSlugRaw) || !isPlanAvailableForCheckout(planSlugRaw)) {
    redirect('/settings/plano?error=' + encodeURIComponent('Plano inválido.'))
  }

  const result = await scheduleBusinessPlanDowngrade(businessId, planSlugRaw)
  revalidatePath('/settings/plano')
  revalidatePath('/planos')
  revalidatePath('/b/dashboard')
  revalidatePath('/p/dashboard')

  if ('error' in result) {
    redirect(`/settings/plano?error=${encodeURIComponent(result.error)}`)
  }

  redirect(
    `/settings/plano?downgrade_scheduled=1&until=${encodeURIComponent(result.accessUntil)}&from=${encodeURIComponent(result.currentPlanName)}&to=${encodeURIComponent(result.targetPlanName)}`,
  )
}
