import 'server-only'

import type { AsaasRecurringBillingType } from '@/lib/billing/asaas/constants'
import { parseAsaasExternalReference } from '@/lib/billing/asaas/constants'
import { isConfirmedAsaasPaymentStatus } from '@/lib/billing/asaas/billing-cycle-entitlement-logic'
import {
  listAsaasCustomerPayments,
  updateAsaasSubscriptionBillingType,
  type AsaasPaymentRecord,
} from '@/lib/billing/asaas/client'

export function mapPaymentBillingTypeToSubscription(
  billingType: string | null | undefined,
): AsaasRecurringBillingType | null {
  if (!billingType) return null
  if (billingType === 'PIX') return 'PIX'
  if (billingType === 'CREDIT_CARD' || billingType === 'DEBIT_CARD') return 'CREDIT_CARD'
  return null
}

function paymentBelongsToBusiness(externalReference: string | null, businessId: string): boolean {
  if (!externalReference) return true
  if (externalReference === businessId) return true
  const parsed = parseAsaasExternalReference(externalReference)
  return parsed?.businessId === businessId
}

function pickLatestConfirmedPaymentBillingType(
  payments: AsaasPaymentRecord[],
): AsaasRecurringBillingType | null {
  const confirmed = payments
    .filter((payment) => isConfirmedAsaasPaymentStatus(payment.status))
    .sort((a, b) => {
      const dateA = a.paymentDate ?? a.dueDate ?? ''
      const dateB = b.paymentDate ?? b.dueDate ?? ''
      return dateB.localeCompare(dateA)
    })

  for (const payment of confirmed) {
    const method = mapPaymentBillingTypeToSubscription(payment.billingType)
    if (method) return method
  }

  return null
}

/** Herda cartão ou PIX do checkout / último pagamento confirmado (evita UNDEFINED no Asaas). */
export async function resolveAsaasRecurringBillingTypeForCustomer(input: {
  customerId: string
  businessId: string
  storedCheckoutPaymentMethod?: string | null
}): Promise<AsaasRecurringBillingType> {
  const fromStored = mapPaymentBillingTypeToSubscription(input.storedCheckoutPaymentMethod)
  if (fromStored) return fromStored

  const payments = await listAsaasCustomerPayments(input.customerId, 24)
  const scoped = payments.filter((payment) =>
    paymentBelongsToBusiness(payment.externalReference, input.businessId),
  )

  const fromScoped = pickLatestConfirmedPaymentBillingType(scoped)
  if (fromScoped) return fromScoped

  const fromAny = pickLatestConfirmedPaymentBillingType(payments)
  if (fromAny) return fromAny

  return 'CREDIT_CARD'
}

/** Fixa PIX ou cartão na assinatura após o cliente pagar (remove "pergunte ao cliente" no Asaas). */
export async function syncAsaasSubscriptionBillingTypeFromPayment(input: {
  subscriptionId: string | null | undefined
  paymentBillingType: string | null | undefined
}): Promise<void> {
  const subscriptionId = input.subscriptionId?.trim()
  if (!subscriptionId) return

  const billingType = mapPaymentBillingTypeToSubscription(input.paymentBillingType)
  if (!billingType) return

  await updateAsaasSubscriptionBillingType(subscriptionId, billingType, {
    updatePendingPayments: true,
  })
}
