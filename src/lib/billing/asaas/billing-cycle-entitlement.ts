import 'server-only'

import {
  getSubscriptionBillingPeriod,
  listAsaasCustomerPayments,
  subscriptionHasConfirmedPayment,
  type SubscriptionBillingPeriod,
} from '@/lib/billing/asaas/client'
import {
  isConfirmedAsaasPaymentStatus,
  paymentMatchesBusinessExternalReference,
  resolveEntitlementFromDbCycle,
} from '@/lib/billing/asaas/billing-cycle-entitlement-logic'
import { inferCycleStartFromEnd } from '@/lib/billing/asaas/proration'
import type { PlanSlug } from '@/lib/plans/types'

export type BillingCycleEntitlement = {
  eligible: boolean
  cycleStart: string | null
  cycleEnd: string | null
}

export async function resolveBillingCycleEntitlement(input: {
  businessId: string
  subscriptionId: string
  asaasCustomerId: string | null
  storedPlanSlug: PlanSlug | null
  billingCycleStart?: string | null
  billingCycleEnd?: string | null
}): Promise<BillingCycleEntitlement> {
  const fromDb = resolveEntitlementFromDbCycle({
    billingCycleStart: input.billingCycleStart,
    billingCycleEnd: input.billingCycleEnd,
    storedPlanSlug: input.storedPlanSlug,
  })
  if (fromDb) {
    return {
      eligible: true,
      cycleStart: fromDb.cycleStart,
      cycleEnd: fromDb.cycleEnd,
    }
  }

  const hasSubscriptionPayment = await subscriptionHasConfirmedPayment(input.subscriptionId)
  if (hasSubscriptionPayment) {
    const period = await getSubscriptionBillingPeriod(input.subscriptionId)
    if (period) {
      return {
        eligible: true,
        cycleStart: period.cycleStart,
        cycleEnd: period.cycleEnd,
      }
    }
    return { eligible: true, cycleStart: null, cycleEnd: null }
  }

  if (input.asaasCustomerId) {
    const standalone = await resolveStandaloneProrationEntitlement({
      businessId: input.businessId,
      asaasCustomerId: input.asaasCustomerId,
      billingCycleEnd: input.billingCycleEnd,
    })
    if (standalone) return standalone
  }

  return { eligible: false, cycleStart: null, cycleEnd: null }
}

async function resolveStandaloneProrationEntitlement(input: {
  businessId: string
  asaasCustomerId: string
  billingCycleEnd?: string | null
}): Promise<BillingCycleEntitlement | null> {
  const payments = await listAsaasCustomerPayments(input.asaasCustomerId, 40)
  const cycleEnd = input.billingCycleEnd?.trim()

  for (const payment of payments) {
    if (payment.subscriptionId) continue
    if (!isConfirmedAsaasPaymentStatus(payment.status)) continue
    if (!paymentMatchesBusinessExternalReference(payment.externalReference, input.businessId)) {
      continue
    }

    if (cycleEnd && payment.dueDate && payment.dueDate > cycleEnd) continue

    const resolvedEnd = cycleEnd ?? payment.dueDate
    if (!resolvedEnd) continue

    const cycleStart = inferCycleStartFromEnd(resolvedEnd, payment.dueDate)
    return {
      eligible: true,
      cycleStart,
      cycleEnd: resolvedEnd,
    }
  }

  return null
}

export async function resolveBillingCyclePeriod(input: {
  subscriptionId: string
  billingCycleStart?: string | null
  billingCycleEnd?: string | null
}): Promise<SubscriptionBillingPeriod | null> {
  const cycleStart = input.billingCycleStart?.trim()
  const cycleEnd = input.billingCycleEnd?.trim()
  if (cycleStart && cycleEnd) {
    return {
      cycleStart,
      cycleEnd,
      lastPaidDueDate: cycleStart,
    }
  }

  return getSubscriptionBillingPeriod(input.subscriptionId)
}
