'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/db-client/admin'
import { createClient } from '@/lib/db-client/server'
import {
  buildAsaasExternalReference,
  isAsaasBillablePlan,
} from '@/lib/billing/asaas/constants'
import {
  createAsaasSubscription,
  deleteAsaasSubscription,
  getAsaasSubscription,
} from '@/lib/billing/asaas/client'
import { pickBillingCycleEndForPaidAccess } from '@/lib/billing/asaas/billing-cycle-entitlement-logic'
import { mapAsaasBillingTypeToMethod } from '@/lib/billing/asaas/checkout-guard-logic'
import {
  resolveAsaasRecurringBillingTypeForCustomer,
  syncAsaasSubscriptionBillingTypeFromPayment,
} from '@/lib/billing/asaas/subscription-billing-type'
import { resolvePlanMonthlyPriceBrl } from '@/lib/billing/asaas/proration'
import { withKlieenBillingMerchant } from '@/lib/billing/klieen-billing-disclosure'
import { isPlanSlug } from '@/lib/plans/catalog'
import type { PlanSlug } from '@/lib/plans/types'

export type RevertScheduledDowngradeResult =
  | { success: true; planName: string }
  | { error: string }

export async function revertBusinessScheduledPlanDowngrade(
  businessId: string,
): Promise<RevertScheduledDowngradeResult> {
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

  const { data: sub } = await admin
    .from('business_subscriptions')
    .select(
      `
      asaas_customer_id,
      asaas_subscription_id,
      asaas_checkout_payment_method,
      scheduled_plan_slug,
      expires_at,
      billing_cycle_end,
      plan:subscription_plans ( slug, name )
    `,
    )
    .eq('business_id', businessId)
    .maybeSingle()

  if (!sub?.scheduled_plan_slug) {
    return { error: 'Não há downgrade agendado para reverter.' }
  }

  if (!sub.expires_at || new Date(sub.expires_at).getTime() <= Date.now()) {
    return { error: 'O prazo do plano atual já encerrou. Assine novamente se precisar alterar o plano.' }
  }

  if (!sub.asaas_customer_id) {
    return { error: 'Conta de cobrança não encontrada. Fale com o suporte.' }
  }

  const rawPlan = sub.plan as { slug: string; name: string } | { slug: string; name: string }[] | null
  const planRow = Array.isArray(rawPlan) ? rawPlan[0] : rawPlan
  if (!planRow?.slug || !isPlanSlug(planRow.slug) || planRow.slug === 'gratis') {
    return { error: 'Plano inválido para reverter downgrade.' }
  }

  const planSlug = planRow.slug as PlanSlug
  if (!isAsaasBillablePlan(planSlug)) {
    return {
      error:
        'Este plano foi definido pela equipe KLIEEN. Para alterar, fale conosco pela central de ajuda.',
    }
  }

  const scheduledSubscriptionId = sub.asaas_subscription_id
  let inheritedBillingType = mapAsaasBillingTypeToMethod(null)

  if (scheduledSubscriptionId) {
    const scheduledSub = await getAsaasSubscription(scheduledSubscriptionId)
    inheritedBillingType = mapAsaasBillingTypeToMethod(scheduledSub?.billingType)

    const scheduledParsed = scheduledSub?.externalReference
    const isScheduledDowngradeSub =
      scheduledParsed &&
      buildAsaasExternalReference(businessId, sub.scheduled_plan_slug as PlanSlug) === scheduledParsed

    if (isScheduledDowngradeSub && scheduledSub && !scheduledSub.deleted && scheduledSub.status !== 'INACTIVE') {
      const deleted = await deleteAsaasSubscription(scheduledSubscriptionId)
      if ('error' in deleted) return { error: deleted.error }
    }
  }

  const planName = planRow.name
  const monthlyValue = resolvePlanMonthlyPriceBrl(planSlug)
  const nextDueDate = pickBillingCycleEndForPaidAccess({
    billingCycleEnd: sub.billing_cycle_end,
    expiresAt: sub.expires_at,
    nextDueDate: null,
  })

  if (!nextDueDate) {
    return {
      error:
        'Não foi possível determinar a próxima cobrança. Assine novamente ou fale com o suporte.',
    }
  }

  const externalReference = buildAsaasExternalReference(businessId, planSlug)
  const billingType =
    inheritedBillingType ??
    (await resolveAsaasRecurringBillingTypeForCustomer({
      customerId: sub.asaas_customer_id,
      businessId,
      storedCheckoutPaymentMethod: sub.asaas_checkout_payment_method,
    }))

  const subscription = await createAsaasSubscription({
    customerId: sub.asaas_customer_id,
    value: monthlyValue,
    description: withKlieenBillingMerchant(
      `KLIEEN ${planName} — ${business.name} (reversão de downgrade agendado)`,
    ),
    externalReference,
    nextDueDate,
    billingType,
  })

  if ('error' in subscription) return { error: subscription.error }

  await syncAsaasSubscriptionBillingTypeFromPayment({
    subscriptionId: subscription.id,
    paymentBillingType: billingType,
  })

  await admin
    .from('business_subscriptions')
    .update({
      asaas_subscription_id: subscription.id,
      expires_at: null,
      scheduled_plan_slug: null,
      scheduled_plan_change_at: null,
      asaas_billing_cancelled_at: null,
      asaas_overdue_at: null,
      notes: 'asaas_downgrade_reverted',
      updated_at: new Date().toISOString(),
    })
    .eq('business_id', businessId)

  return { success: true, planName }
}

export async function revertBusinessScheduledPlanDowngradeAction(formData: FormData): Promise<void> {
  const businessId = String(formData.get('business_id') ?? '')
  if (!businessId) {
    redirect('/settings/plano?error=' + encodeURIComponent('Negócio inválido.'))
  }

  const result = await revertBusinessScheduledPlanDowngrade(businessId)
  revalidatePath('/settings/plano')
  revalidatePath('/planos')
  revalidatePath('/b/dashboard')
  revalidatePath('/p/dashboard')

  if ('error' in result) {
    redirect(`/settings/plano?error=${encodeURIComponent(result.error)}`)
  }

  redirect(
    `/settings/plano?downgrade_reverted=1&plan=${encodeURIComponent(result.planName)}`,
  )
}
