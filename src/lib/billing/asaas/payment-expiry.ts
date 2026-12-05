import 'server-only'

import { createAdminClient } from '@/lib/db-client/admin'
import { ASAAS_CHECKOUT_PAYMENT_DEADLINE_HOURS } from '@/lib/billing/asaas/constants'
import {
  deleteAsaasPayment,
  deleteAsaasSubscription,
  getAsaasConfig,
  listAsaasSubscriptionPendingPayments,
  subscriptionHasConfirmedPayment,
} from '@/lib/billing/asaas/client'

function checkoutDeadlineMs(): number {
  return ASAAS_CHECKOUT_PAYMENT_DEADLINE_HOURS * 60 * 60 * 1000
}

export function computeCheckoutPaymentExpiresAt(
  pendingCheckoutAt: string | null | undefined,
): string | null {
  if (!pendingCheckoutAt) return null
  const started = new Date(pendingCheckoutAt)
  if (Number.isNaN(started.getTime())) return null
  return new Date(started.getTime() + checkoutDeadlineMs()).toISOString()
}

export function computeCheckoutHoursLeft(
  pendingCheckoutAt: string | null | undefined,
): number | null {
  const expiresAt = computeCheckoutPaymentExpiresAt(pendingCheckoutAt)
  if (!expiresAt) return null
  const msLeft = new Date(expiresAt).getTime() - Date.now()
  if (msLeft <= 0) return 0
  return Math.ceil(msLeft / (60 * 60 * 1000))
}

export async function markAsaasCheckoutStarted(businessId: string): Promise<void> {
  const admin = createAdminClient()
  await admin
    .from('business_subscriptions')
    .update({
      asaas_pending_checkout_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    })
    .eq('business_id', businessId)
}

export async function clearAsaasPendingCheckout(businessId: string): Promise<void> {
  const admin = createAdminClient()
  await admin
    .from('business_subscriptions')
    .update({
      asaas_pending_checkout_at: null,
      updated_at: new Date().toISOString(),
    })
    .eq('business_id', businessId)
}

export async function expireAsaasPendingCheckoutIfNeeded(businessId: string): Promise<boolean> {
  if (!getAsaasConfig()) return false

  const admin = createAdminClient()
  const { data: sub } = await admin
    .from('business_subscriptions')
    .select('asaas_pending_checkout_at, asaas_subscription_id')
    .eq('business_id', businessId)
    .maybeSingle()

  if (!sub?.asaas_pending_checkout_at) return false

  const expiresAt = computeCheckoutPaymentExpiresAt(sub.asaas_pending_checkout_at)
  if (!expiresAt || new Date(expiresAt).getTime() > Date.now()) return false

  const subscriptionId = sub.asaas_subscription_id

  if (subscriptionId) {
    const pendingPayments = await listAsaasSubscriptionPendingPayments(subscriptionId)
    for (const payment of pendingPayments) {
      await deleteAsaasPayment(payment.id)
    }

    const hasPaid = await subscriptionHasConfirmedPayment(subscriptionId)
    if (!hasPaid) {
      await deleteAsaasSubscription(subscriptionId)
      await admin
        .from('business_subscriptions')
        .update({
          asaas_subscription_id: null,
          notes: 'asaas_checkout_expired',
          updated_at: new Date().toISOString(),
        })
        .eq('business_id', businessId)
    }
  }

  await admin
    .from('business_subscriptions')
    .update({
      asaas_pending_checkout_at: null,
      asaas_checkout_plan_slug: null,
      asaas_checkout_payment_method: null,
      asaas_checkout_locked_at: null,
      updated_at: new Date().toISOString(),
    })
    .eq('business_id', businessId)

  return true
}

export type ExpireAsaasPendingCheckoutsCronResult = {
  scanned: number
  expired: number
  errors: number
}

export async function runExpireAsaasPendingCheckoutsCron(): Promise<ExpireAsaasPendingCheckoutsCronResult> {
  if (!getAsaasConfig()) {
    return { scanned: 0, expired: 0, errors: 0 }
  }

  const admin = createAdminClient()
  const cutoff = new Date(Date.now() - checkoutDeadlineMs()).toISOString()

  const { data: rows, error } = await admin
    .from('business_subscriptions')
    .select('business_id')
    .not('asaas_pending_checkout_at', 'is', null)
    .lte('asaas_pending_checkout_at', cutoff)

  if (error) {
    console.error('[expire-asaas-pending-checkouts] list failed:', error.message)
    throw new Error('Não foi possível listar checkouts pendentes expirados.')
  }

  const candidates = rows ?? []
  if (candidates.length === 0) {
    return { scanned: 0, expired: 0, errors: 0 }
  }

  let expired = 0
  let errors = 0

  for (const row of candidates) {
    try {
      const didExpire = await expireAsaasPendingCheckoutIfNeeded(row.business_id)
      if (didExpire) expired++
    } catch (err) {
      errors++
      const message = err instanceof Error ? err.message : 'unknown'
      console.error('[expire-asaas-pending-checkouts]', row.business_id, message)
    }
  }

  return { scanned: candidates.length, expired, errors }
}
