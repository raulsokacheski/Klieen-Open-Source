'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/db-client/admin'
import { createClient } from '@/lib/db-client/server'
import {
  buildAsaasExternalReference,
  isAsaasBillablePlan,
} from '@/lib/billing/asaas/constants'
import { createAsaasSubscription } from '@/lib/billing/asaas/client'
import { pickBillingCycleEndForPaidAccess } from '@/lib/billing/asaas/billing-cycle-entitlement-logic'
import { applyAsaasSubscriptionReactivated } from '@/lib/billing/asaas/lifecycle'
import {
  resolveAsaasRecurringBillingTypeForCustomer,
  syncAsaasSubscriptionBillingTypeFromPayment,
} from '@/lib/billing/asaas/subscription-billing-type'
import { resolvePlanMonthlyPriceBrl } from '@/lib/billing/asaas/proration'
import { withKlieenBillingMerchant } from '@/lib/billing/klieen-billing-disclosure'
import { isPlanSlug } from '@/lib/plans/catalog'
import type { PlanSlug } from '@/lib/plans/types'

export type RevertCancellationResult =
  | { success: true; planName: string }
  | { error: string }

export async function revertBusinessAsaasSubscriptionCancellation(
  businessId: string,
): Promise<RevertCancellationResult> {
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
      asaas_billing_cancelled_at,
      asaas_checkout_payment_method,
      expires_at,
      billing_cycle_end,
      plan:subscription_plans ( slug, name )
    `,
    )
    .eq('business_id', businessId)
    .maybeSingle()

  if (!sub?.asaas_billing_cancelled_at) {
    return { error: 'Não há cancelamento agendado para reverter.' }
  }

  if (!sub.expires_at || new Date(sub.expires_at).getTime() <= Date.now()) {
    return { error: 'O prazo do plano pago já encerrou. Assine novamente para continuar.' }
  }

  if (!sub.asaas_customer_id) {
    return { error: 'Conta de cobrança não encontrada. Fale com o suporte.' }
  }

  const rawPlan = sub.plan as { slug: string; name: string } | { slug: string; name: string }[] | null
  const planRow = Array.isArray(rawPlan) ? rawPlan[0] : rawPlan
  if (!planRow?.slug || !isPlanSlug(planRow.slug) || planRow.slug === 'gratis') {
    return { error: 'Plano inválido para reativação.' }
  }

  const planSlug = planRow.slug as PlanSlug
  if (!isAsaasBillablePlan(planSlug)) {
    return {
      error:
        'Este plano foi definido pela equipe KLIEEN. Para reativar, fale conosco pela central de ajuda.',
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
  const billingType = await resolveAsaasRecurringBillingTypeForCustomer({
    customerId: sub.asaas_customer_id,
    businessId,
    storedCheckoutPaymentMethod: sub.asaas_checkout_payment_method,
  })

  const subscription = await createAsaasSubscription({
    customerId: sub.asaas_customer_id,
    value: monthlyValue,
    description: withKlieenBillingMerchant(
      `KLIEEN ${planName} — ${business.name} (reativação da assinatura)`,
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

  await applyAsaasSubscriptionReactivated(businessId, subscription.id)

  return { success: true, planName }
}

export async function revertBusinessAsaasSubscriptionCancellationAction(
  formData: FormData,
): Promise<void> {
  const businessId = String(formData.get('business_id') ?? '')
  if (!businessId) {
    redirect('/settings/plano?error=' + encodeURIComponent('Negócio inválido.'))
  }

  const result = await revertBusinessAsaasSubscriptionCancellation(businessId)
  revalidatePath('/settings/plano')
  revalidatePath('/planos')
  revalidatePath('/b/dashboard')
  revalidatePath('/p/dashboard')

  if ('error' in result) {
    redirect(`/settings/plano?error=${encodeURIComponent(result.error)}`)
  }

  redirect(
    `/settings/plano?reactivated=1&plan=${encodeURIComponent(result.planName)}`,
  )
}
