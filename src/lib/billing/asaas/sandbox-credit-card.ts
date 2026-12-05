import 'server-only'

import type { PlanSlug } from '@/lib/plans/types'
import {
  confirmAsaasSandboxPayment,
  getAsaasPayment,
  isAsaasSandbox,
  listAsaasSubscriptionPendingPayments,
  subscriptionHasConfirmedPayment,
} from '@/lib/billing/asaas/client'
import { isPaymentDueOnOrBeforeToday } from '@/lib/billing/asaas/payment-visibility'
import { applyAsaasPaymentConfirmed } from '@/lib/billing/asaas/lifecycle'

const CONFIRMED_PAYMENT_STATUSES = new Set(['CONFIRMED', 'RECEIVED'])

async function confirmSandboxPaymentIfPending(paymentId: string): Promise<boolean> {
  const payment = await getAsaasPayment(paymentId)
  if (payment?.status && CONFIRMED_PAYMENT_STATUSES.has(payment.status)) {
    return true
  }

  const confirmed = await confirmAsaasSandboxPayment(paymentId)
  if ('error' in confirmed) return false

  const updated = await getAsaasPayment(paymentId)
  return Boolean(updated?.status && CONFIRMED_PAYMENT_STATUSES.has(updated.status))
}

/**
 * No sandbox, cobranças de cartão (especialmente de assinatura) podem ficar PENDING
 * até confirmação manual. Usa POST /v3/sandbox/payment/{id}/confirm e ativa o plano
 * localmente quando o webhook ainda não alcança o ambiente de dev.
 *
 * Em upgrade proporcional, a assinatura nova tem nextDueDate no fim do ciclo — o Asaas
 * já cria a parcela futura (ex.: R$ 59,90 em 21/07), mas ela NÃO deve ser confirmada
 * agora; só a cobrança avulsa do proporcional (extraPaymentIds) ou parcelas vencendo hoje.
 */
export async function tryFinalizeSandboxCreditCardCheckout(input: {
  businessId: string
  planSlug: PlanSlug
  asaasCustomerId: string
  subscriptionId: string
  extraPaymentIds?: string[]
}): Promise<void> {
  if (!isAsaasSandbox()) return

  const paymentIds = new Set(input.extraPaymentIds ?? [])
  const proportionalUpgrade = (input.extraPaymentIds?.length ?? 0) > 0

  if (!proportionalUpgrade) {
    for (const payment of await listAsaasSubscriptionPendingPayments(input.subscriptionId)) {
      if (!isPaymentDueOnOrBeforeToday(payment.dueDate)) continue
      paymentIds.add(payment.id)
    }
  }

  let hasConfirmedPayment = false
  for (const paymentId of paymentIds) {
    if (await confirmSandboxPaymentIfPending(paymentId)) {
      hasConfirmedPayment = true
    }
  }

  if (!hasConfirmedPayment) {
    hasConfirmedPayment = await subscriptionHasConfirmedPayment(input.subscriptionId)
  }

  if (!hasConfirmedPayment) return

  await applyAsaasPaymentConfirmed({
    businessId: input.businessId,
    planSlug: input.planSlug,
    asaasCustomerId: input.asaasCustomerId,
    asaasSubscriptionId: input.subscriptionId,
  })
}
