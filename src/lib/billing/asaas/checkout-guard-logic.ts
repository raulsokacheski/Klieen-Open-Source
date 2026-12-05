import type { AsaasRecurringBillingType } from '@/lib/billing/asaas/constants'
import type { PlanSlug } from '@/lib/plans/types'

export type PendingCheckoutCandidate = {
  subscriptionId: string
  paymentMethod: AsaasRecurringBillingType
}

export type CheckoutIntentDecision =
  | { action: 'reuse' }
  | { action: 'replace_required' }
  | { action: 'create' }
  | { action: 'blocked'; message: string }

export function isSubscriptionUsableStatus(sub: {
  deleted: boolean
  status: string | null
} | null): boolean {
  if (!sub || sub.deleted) return false
  const status = (sub.status ?? '').toUpperCase()
  return status !== 'INACTIVE' && status !== 'EXPIRED'
}

export function mapAsaasBillingTypeToMethod(
  billingType: string | null | undefined,
): AsaasRecurringBillingType | null {
  const normalized = (billingType ?? '').toUpperCase()
  if (normalized === 'PIX') return 'PIX'
  if (normalized === 'CREDIT_CARD' || normalized === 'DEBIT_CARD') return 'CREDIT_CARD'
  return null
}

export function decideCheckoutIntent(input: {
  targetPlanSlug: PlanSlug
  storedPlanSlug: PlanSlug | null
  requestedMethod: AsaasRecurringBillingType
  replacePendingCheckout: boolean
  pending: PendingCheckoutCandidate | null
  pendingPlanSlug: PlanSlug | null
  subscriptionHasConfirmedPayment: boolean
}): CheckoutIntentDecision {
  if (!input.pending) {
    if (
      input.storedPlanSlug &&
      input.storedPlanSlug !== 'gratis' &&
      input.storedPlanSlug === input.targetPlanSlug &&
      input.subscriptionHasConfirmedPayment
    ) {
      return {
        action: 'blocked',
        message: 'Este negócio já possui assinatura ativa deste plano.',
      }
    }
    return { action: 'create' }
  }

  const pendingOnDifferentPlan =
    input.pendingPlanSlug !== null && input.pendingPlanSlug !== input.targetPlanSlug

  if (pendingOnDifferentPlan) {
    if (input.replacePendingCheckout) {
      return { action: 'create' }
    }
    return { action: 'replace_required' }
  }

  if (input.pending.paymentMethod === input.requestedMethod) {
    return { action: 'reuse' }
  }

  if (
    input.storedPlanSlug &&
    input.storedPlanSlug !== 'gratis' &&
    input.storedPlanSlug === input.targetPlanSlug &&
    input.subscriptionHasConfirmedPayment
  ) {
    return {
      action: 'blocked',
      message: 'Este negócio já possui assinatura ativa deste plano.',
    }
  }

  if (input.replacePendingCheckout) {
    return { action: 'create' }
  }

  return { action: 'replace_required' }
}

export function isCheckoutLockStale(
  lockedAt: string | null | undefined,
  nowMs: number,
  ttlMs: number,
): boolean {
  if (!lockedAt) return true
  const lockedMs = new Date(lockedAt).getTime()
  if (Number.isNaN(lockedMs)) return true
  return nowMs - lockedMs >= ttlMs
}
