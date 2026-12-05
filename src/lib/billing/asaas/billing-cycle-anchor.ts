import 'server-only'

import { getSubscriptionBillingPeriod } from '@/lib/billing/asaas/client'
import { inferCycleStartFromEnd } from '@/lib/billing/asaas/proration'
import {
  isBillingCycleEndActive,
  resolveEntitlementFromDbCycle,
} from '@/lib/billing/asaas/billing-cycle-entitlement-logic'

export type BillingCycleFields = {
  billing_cycle_start: string | null
  billing_cycle_end: string | null
}

export async function resolveBillingCycleFieldsForSubscriptionPayment(
  subscriptionId: string,
): Promise<BillingCycleFields> {
  const period = await getSubscriptionBillingPeriod(subscriptionId)
  if (!period) return { billing_cycle_start: null, billing_cycle_end: null }
  return {
    billing_cycle_start: period.cycleStart,
    billing_cycle_end: period.cycleEnd,
  }
}

export function resolveBillingCycleFieldsFromPeriod(input: {
  cycleStart: string
  cycleEnd: string
}): BillingCycleFields {
  return {
    billing_cycle_start: input.cycleStart,
    billing_cycle_end: input.cycleEnd,
  }
}

export async function resolveBillingCycleFieldsOnStandalonePayment(input: {
  subscriptionId: string | null
  existingStart: string | null
  existingEnd: string | null
}): Promise<BillingCycleFields> {
  if (input.existingEnd && isBillingCycleEndActive(input.existingEnd)) {
    return {
      billing_cycle_start: input.existingStart,
      billing_cycle_end: input.existingEnd,
    }
  }

  if (input.subscriptionId) {
    const period = await getSubscriptionBillingPeriod(input.subscriptionId)
    if (period) {
      return {
        billing_cycle_start: period.cycleStart,
        billing_cycle_end: period.cycleEnd,
      }
    }

    const fromSub = await resolveBillingCycleFieldsForSubscriptionPayment(input.subscriptionId)
    if (fromSub.billing_cycle_end) return fromSub
  }

  if (input.existingEnd) {
    return {
      billing_cycle_start:
        input.existingStart ?? inferCycleStartFromEnd(input.existingEnd),
      billing_cycle_end: input.existingEnd,
    }
  }

  return { billing_cycle_start: null, billing_cycle_end: null }
}

export function pickBillingCycleEndForDowngrade(input: {
  billingCycleEnd: string | null | undefined
  nextDueDate: string | null | undefined
  billingPeriodCycleEnd: string | null | undefined
}): string | null {
  const dbEnd = input.billingCycleEnd?.trim()
  if (dbEnd && isBillingCycleEndActive(dbEnd)) return dbEnd

  const fromPeriod = input.billingPeriodCycleEnd?.trim()
  if (fromPeriod) return fromPeriod

  const nextDue = input.nextDueDate?.trim()
  if (nextDue) return nextDue

  return null
}

export { resolveEntitlementFromDbCycle, isBillingCycleEndActive }
