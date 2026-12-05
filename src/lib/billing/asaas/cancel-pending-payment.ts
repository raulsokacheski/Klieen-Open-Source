'use server'

import { revalidatePath } from 'next/cache'
import { createAdminClient } from '@/lib/db-client/admin'
import { createClient } from '@/lib/db-client/server'
import { parseAsaasExternalReference } from '@/lib/billing/asaas/constants'
import {
  deleteAsaasPayment,
  deleteAsaasSubscription,
  getAsaasConfig,
  getAsaasPayment,
  listAsaasSubscriptionPendingPayments,
  subscriptionHasConfirmedPayment,
} from '@/lib/billing/asaas/client'
import { reconcilePendingCheckoutWithAsaas } from '@/lib/billing/asaas/checkout-guard'
import { isPendingPaymentStatus } from '@/lib/billing/asaas/payment-labels'
import { isAutoBillingType } from '@/lib/billing/asaas/payment-visibility'

function paymentBelongsToBusiness(externalReference: string | null, businessId: string): boolean {
  if (!externalReference) return true
  if (externalReference === businessId) return true
  const parsed = parseAsaasExternalReference(externalReference)
  return parsed?.businessId === businessId
}

function paymentCanBeCancelled(input: {
  status: string
  billingType: string | null
  isCheckoutFlow: boolean
}): boolean {
  if (!isPendingPaymentStatus(input.status)) return false
  if (input.isCheckoutFlow) return true
  return !isAutoBillingType(input.billingType)
}

export async function cancelPendingBillingPaymentAction(input: {
  businessId: string
  paymentId: string
}): Promise<{ success: true } | { error: string }> {
  const businessId = input.businessId?.trim()
  const paymentId = input.paymentId?.trim()

  if (!businessId || !paymentId) {
    return { error: 'Dados inválidos para cancelar a cobrança.' }
  }

  if (!getAsaasConfig()) {
    return { error: 'Cobrança indisponível no momento.' }
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Faça login para continuar.' }

  const admin = createAdminClient()
  const { data: business } = await admin
    .from('businesses')
    .select('id, user_id')
    .eq('id', businessId)
    .maybeSingle()

  if (!business || business.user_id !== user.id) {
    return { error: 'Sem permissão para este negócio.' }
  }

  const { data: subRow } = await admin
    .from('business_subscriptions')
    .select('asaas_customer_id, asaas_pending_checkout_at')
    .eq('business_id', businessId)
    .maybeSingle()

  if (!subRow?.asaas_customer_id) {
    return { error: 'Nenhuma cobrança encontrada para este negócio.' }
  }

  const payment = await getAsaasPayment(paymentId)
  if (!payment) {
    return { error: 'Cobrança não encontrada.' }
  }

  if (payment.customerId && payment.customerId !== subRow.asaas_customer_id) {
    return { error: 'Sem permissão para cancelar esta cobrança.' }
  }

  if (!paymentBelongsToBusiness(payment.externalReference, businessId)) {
    return { error: 'Sem permissão para cancelar esta cobrança.' }
  }

  const isCheckoutFlow = Boolean(subRow.asaas_pending_checkout_at)
  if (
    !paymentCanBeCancelled({
      status: payment.status,
      billingType: payment.billingType,
      isCheckoutFlow,
    })
  ) {
    return { error: 'Esta cobrança não pode ser cancelada manualmente.' }
  }

  const deleted = await deleteAsaasPayment(paymentId)
  if ('error' in deleted) {
    return { error: deleted.error }
  }

  const subscriptionId = payment.subscriptionId
  if (subscriptionId) {
    const hasPaid = await subscriptionHasConfirmedPayment(subscriptionId)
    if (!hasPaid) {
      const remaining = await listAsaasSubscriptionPendingPayments(subscriptionId)
      if (remaining.length === 0) {
        await deleteAsaasSubscription(subscriptionId)
      }
    }
  }

  await reconcilePendingCheckoutWithAsaas(businessId)

  revalidatePath('/settings/plano')
  revalidatePath('/settings/plano/historico')

  return { success: true }
}
