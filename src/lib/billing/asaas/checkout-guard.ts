import 'server-only'

import type { SupabaseClient } from '@supabase/supabase-js'
import { createAdminClient } from '@/lib/db-client/admin'
import { createClient } from '@/lib/db-client/server'
import { isPlanSlug } from '@/lib/plans/catalog'
import type { PlanSlug } from '@/lib/plans/types'
import {
  buildAsaasExternalReference,
  parseAsaasExternalReference,
  type AsaasRecurringBillingType,
} from '@/lib/billing/asaas/constants'
import {
  decideCheckoutIntent,
  isSubscriptionUsableStatus,
  mapAsaasBillingTypeToMethod,
  type PendingCheckoutCandidate,
} from '@/lib/billing/asaas/checkout-guard-logic'
import { resolvePixCheckoutResult } from '@/lib/billing/asaas/checkout-reuse'
import {
  deleteAsaasPayment,
  deleteAsaasSubscription,
  getAsaasConfig,
  getAsaasCustomer,
  getAsaasSubscription,
  getAsaasSubscriptionCheckoutUrl,
  listAsaasCustomerPayments,
  listAsaasCustomerSubscriptions,
  listAsaasSubscriptionPendingPayments,
  listAsaasSubscriptionPaymentsByStatus,
  subscriptionHasConfirmedPayment,
  type AsaasPixQrCodeData,
} from '@/lib/billing/asaas/client'
import {
  clearAsaasPendingCheckout,
  computeCheckoutHoursLeft,
  expireAsaasPendingCheckoutIfNeeded,
} from '@/lib/billing/asaas/payment-expiry'

export const CHECKOUT_LOCK_TTL_MS = 2 * 60 * 1000

export type CheckoutIntentResult =
  | {
      action: 'reuse'
      subscriptionId: string
      paymentMethod: AsaasRecurringBillingType
      pix?: AsaasPixQrCodeData
      paymentUrl?: string | null
    }
  | {
      action: 'replace_required'
      subscriptionId: string
      currentMethod: AsaasRecurringBillingType
      requestedMethod: AsaasRecurringBillingType
    }
  | { action: 'create' }
  | { action: 'blocked'; message: string }

export type PendingCheckoutPreview = {
  /** Plano da cobrança já iniciada (pode ser diferente da página atual). */
  pendingPlanSlug: PlanSlug
  paymentMethod: AsaasRecurringBillingType
  subscriptionId: string
  hoursLeft: number | null
}

type AdminClient = SupabaseClient

function parseStoredPlanSlug(rawPlan: unknown): PlanSlug | null {
  const planRow = Array.isArray(rawPlan) ? rawPlan[0] : rawPlan
  if (!planRow || typeof planRow !== 'object') return null
  const slug = (planRow as { slug?: string }).slug
  return slug && isPlanSlug(slug) ? slug : null
}

function externalReferenceMatchesIntent(
  externalReference: string | null | undefined,
  businessId: string,
  planSlug: PlanSlug,
): boolean {
  const parsed = parseAsaasExternalReference(externalReference)
  return parsed?.businessId === businessId && parsed.planSlug === planSlug
}

function paymentMatchesIntent(
  externalReference: string | null | undefined,
  businessId: string,
  planSlug: PlanSlug,
): boolean {
  if (externalReferenceMatchesIntent(externalReference, businessId, planSlug)) return true
  const expected = buildAsaasExternalReference(businessId, planSlug)
  return externalReference === expected || externalReference === businessId
}

async function detectSubscriptionPaymentMethod(
  subscriptionId: string,
  billingType: string | null | undefined,
): Promise<AsaasRecurringBillingType> {
  const fromSubscription = mapAsaasBillingTypeToMethod(billingType)
  if (fromSubscription) return fromSubscription

  for (const status of ['PENDING', 'OVERDUE'] as const) {
    const payments = await listAsaasSubscriptionPaymentsByStatus(subscriptionId, status)
    for (const payment of payments) {
      const method = mapAsaasBillingTypeToMethod(payment.billingType)
      if (method) return method
    }
  }

  return 'PIX'
}

async function subscriptionIsPendingCheckout(subscriptionId: string): Promise<boolean> {
  const hasPaid = await subscriptionHasConfirmedPayment(subscriptionId)
  if (hasPaid) return false

  const sub = await getAsaasSubscription(subscriptionId)
  if (!sub || !isSubscriptionUsableStatus(sub)) return false

  const pending = await listAsaasSubscriptionPendingPayments(subscriptionId)
  if (pending.length > 0) return true

  const overdue = await listAsaasSubscriptionPaymentsByStatus(subscriptionId, 'OVERDUE')
  return overdue.length > 0
}

async function subscriptionHasPendingPixRenewal(subscriptionId: string): Promise<boolean> {
  const hasPaid = await subscriptionHasConfirmedPayment(subscriptionId)
  if (!hasPaid) return false

  for (const status of ['PENDING', 'OVERDUE'] as const) {
    const payments = await listAsaasSubscriptionPaymentsByStatus(subscriptionId, status)
    for (const payment of payments) {
      if (mapAsaasBillingTypeToMethod(payment.billingType) === 'PIX') {
        return true
      }
    }
  }

  return false
}

async function clearStalePendingCheckoutDb(
  admin: AdminClient,
  businessId: string,
  options?: { clearSubscriptionId?: boolean; clearBillingLifecycleFlags?: boolean },
): Promise<void> {
  await clearAsaasPendingCheckout(businessId)
  await clearCheckoutIntent(businessId)
  const update: Record<string, unknown> = {
    updated_at: new Date().toISOString(),
  }
  if (options?.clearSubscriptionId !== false) {
    update.asaas_subscription_id = null
  }
  if (options?.clearBillingLifecycleFlags) {
    update.asaas_billing_cancelled_at = null
    update.asaas_overdue_at = null
    update.scheduled_plan_slug = null
    update.scheduled_plan_change_at = null
  }
  await admin.from('business_subscriptions').update(update).eq('business_id', businessId)
}

/** Cliente apagado/removido no Asaas — desvincula cobrança local (mantém plano e expires_at). */
async function clearAsaasBillingLinkDb(admin: AdminClient, businessId: string): Promise<void> {
  await clearAsaasPendingCheckout(businessId)
  await clearCheckoutIntent(businessId)
  await admin
    .from('business_subscriptions')
    .update({
      asaas_customer_id: null,
      asaas_subscription_id: null,
      asaas_billing_cancelled_at: null,
      asaas_overdue_at: null,
      scheduled_plan_slug: null,
      scheduled_plan_change_at: null,
      updated_at: new Date().toISOString(),
    })
    .eq('business_id', businessId)
}

/**
 * Limpa flags locais de checkout/cobrança quando o Asaas não tem mais vínculo
 * (ex.: cliente ou assinatura apagados manualmente no dashboard Asaas).
 */
export async function reconcileAsaasBillingWithRemote(businessId: string): Promise<boolean> {
  return reconcilePendingCheckoutWithAsaas(businessId)
}

/**
 * @deprecated Preferir {@link reconcileAsaasBillingWithRemote} — nome mais amplo (checkout + cliente removido).
 */
export async function reconcilePendingCheckoutWithAsaas(businessId: string): Promise<boolean> {
  if (!getAsaasConfig()) return false

  const admin = createAdminClient()
  const { data: subRow } = await admin
    .from('business_subscriptions')
    .select(
      `
      asaas_customer_id,
      asaas_subscription_id,
      asaas_checkout_plan_slug,
      asaas_checkout_payment_method,
      asaas_pending_checkout_at
    `,
    )
    .eq('business_id', businessId)
    .maybeSingle()

  if (!subRow) return false

  if (subRow.asaas_customer_id) {
    const customer = await getAsaasCustomer(subRow.asaas_customer_id)
    if (!customer || customer.deleted) {
      await clearAsaasBillingLinkDb(admin, businessId)
      return true
    }
  }

  const hasCheckoutState = Boolean(
    subRow.asaas_pending_checkout_at ||
      subRow.asaas_checkout_plan_slug ||
      subRow.asaas_subscription_id,
  )
  if (!hasCheckoutState) return false

  if (!subRow.asaas_customer_id && (subRow.asaas_pending_checkout_at || subRow.asaas_checkout_plan_slug)) {
    await clearStalePendingCheckoutDb(admin, businessId, {
      clearSubscriptionId: true,
      clearBillingLifecycleFlags: true,
    })
    return true
  }

  const subscriptionId = subRow.asaas_subscription_id
  if (!subscriptionId) {
    if (subRow.asaas_pending_checkout_at || subRow.asaas_checkout_plan_slug) {
      await clearStalePendingCheckoutDb(admin, businessId, {
        clearSubscriptionId: true,
        clearBillingLifecycleFlags: true,
      })
      return true
    }
    return false
  }

  const asaasSub = await getAsaasSubscription(subscriptionId)
  const subscriptionGone =
    !asaasSub ||
    asaasSub.deleted ||
    asaasSub.status === 'INACTIVE' ||
    asaasSub.status === 'EXPIRED'

  if (subscriptionGone) {
    await clearStalePendingCheckoutDb(admin, businessId, {
      clearSubscriptionId: true,
      clearBillingLifecycleFlags: true,
    })
    return true
  }

  const hasPaid = await subscriptionHasConfirmedPayment(subscriptionId)

  if (hasPaid && subRow.asaas_pending_checkout_at) {
    await clearAsaasPendingCheckout(businessId)
    await clearCheckoutIntent(businessId)
    return true
  }

  if (!hasPaid) {
    const stillPendingOnAsaas =
      (await subscriptionIsPendingCheckout(subscriptionId)) ||
      (subRow.asaas_customer_id
        ? (await findAnyPendingCheckoutForBusiness({
            businessId,
            customerId: subRow.asaas_customer_id,
            storedSubscriptionId: subscriptionId,
            storedCheckoutPlanSlug: subRow.asaas_checkout_plan_slug ?? null,
            storedCheckoutPaymentMethod: subRow.asaas_checkout_payment_method ?? null,
          })) !== null
        : false)

    if (!stillPendingOnAsaas) {
      await clearStalePendingCheckoutDb(admin, businessId, {
        clearSubscriptionId: true,
        clearBillingLifecycleFlags: true,
      })
      return true
    }
  }

  return false
}

async function findPendingSubscriptionForIntent(input: {
  businessId: string
  planSlug: PlanSlug
  customerId: string
  storedSubscriptionId: string | null
  storedCheckoutPlanSlug: string | null
  storedCheckoutPaymentMethod: string | null
}): Promise<PendingCheckoutCandidate | null> {
  const match = await findPendingCheckoutForBusiness({
    businessId: input.businessId,
    customerId: input.customerId,
    storedSubscriptionId: input.storedSubscriptionId,
    storedCheckoutPlanSlug: input.storedCheckoutPlanSlug,
    storedCheckoutPaymentMethod: input.storedCheckoutPaymentMethod,
    filterPlanSlug: input.planSlug,
  })
  if (!match) return null
  return {
    subscriptionId: match.subscriptionId,
    paymentMethod: match.paymentMethod,
  }
}

type PendingCheckoutMatch = PendingCheckoutCandidate & { planSlug: PlanSlug }

async function findPendingCheckoutForBusiness(input: {
  businessId: string
  customerId: string
  storedSubscriptionId: string | null
  storedCheckoutPlanSlug: string | null
  storedCheckoutPaymentMethod: string | null
  filterPlanSlug?: PlanSlug | null
}): Promise<PendingCheckoutMatch | null> {
  const candidates: Array<{ id: string; billingType: string | null; planSlug: PlanSlug }> = []

  const addCandidate = (id: string, billingType: string | null | undefined, planSlug: PlanSlug) => {
    if (input.filterPlanSlug && planSlug !== input.filterPlanSlug) return
    if (candidates.some((c) => c.id === id)) return
    candidates.push({ id, billingType: billingType ?? null, planSlug })
  }

  if (input.storedSubscriptionId) {
    const sub = await getAsaasSubscription(input.storedSubscriptionId)
    const parsed = parseAsaasExternalReference(sub?.externalReference)
    const planSlug =
      parsed?.businessId === input.businessId && parsed.planSlug
        ? parsed.planSlug
        : input.storedCheckoutPlanSlug && isPlanSlug(input.storedCheckoutPlanSlug)
          ? input.storedCheckoutPlanSlug
          : null
    if (
      sub &&
      planSlug &&
      isSubscriptionUsableStatus(sub) &&
      parsed?.businessId === input.businessId
    ) {
      addCandidate(sub.id, sub.billingType, planSlug)
    }
  }

  const customerSubs = await listAsaasCustomerSubscriptions(input.customerId)
  for (const sub of customerSubs) {
    const parsed = parseAsaasExternalReference(sub.externalReference)
    if (parsed?.businessId !== input.businessId || !parsed.planSlug) continue
    if (!isSubscriptionUsableStatus(sub)) continue
    addCandidate(sub.id, sub.billingType, parsed.planSlug)
  }

  const customerPayments = await listAsaasCustomerPayments(input.customerId, 24)
  for (const payment of customerPayments) {
    if (payment.status !== 'PENDING' && payment.status !== 'OVERDUE') continue
    if (!payment.subscriptionId) continue
    const parsed = parseAsaasExternalReference(payment.externalReference)
    if (parsed?.businessId !== input.businessId || !parsed.planSlug) continue
    addCandidate(payment.subscriptionId, payment.billingType, parsed.planSlug)
  }

  for (const candidate of candidates) {
    const isPending =
      (await subscriptionIsPendingCheckout(candidate.id)) ||
      (await subscriptionHasPendingPixRenewal(candidate.id))
    if (!isPending) continue

    const storedMethod = mapAsaasBillingTypeToMethod(input.storedCheckoutPaymentMethod ?? undefined)
    const detectedMethod = await detectSubscriptionPaymentMethod(candidate.id, candidate.billingType)
    const paymentMethod =
      input.storedCheckoutPlanSlug === candidate.planSlug && storedMethod
        ? storedMethod
        : detectedMethod

    return {
      subscriptionId: candidate.id,
      paymentMethod,
      planSlug: candidate.planSlug,
    }
  }

  return null
}

async function findAnyPendingCheckoutForBusiness(input: {
  businessId: string
  customerId: string
  storedSubscriptionId: string | null
  storedCheckoutPlanSlug: string | null
  storedCheckoutPaymentMethod: string | null
}): Promise<PendingCheckoutMatch | null> {
  return findPendingCheckoutForBusiness({
    ...input,
    filterPlanSlug: null,
  })
}

async function syncCanonicalSubscriptionToDb(
  admin: AdminClient,
  businessId: string,
  subscriptionId: string,
  planSlug: PlanSlug,
  paymentMethod: AsaasRecurringBillingType,
): Promise<void> {
  await admin
    .from('business_subscriptions')
    .update({
      asaas_subscription_id: subscriptionId,
      asaas_checkout_plan_slug: planSlug,
      asaas_checkout_payment_method: paymentMethod,
      updated_at: new Date().toISOString(),
    })
    .eq('business_id', businessId)
}

export async function recordCheckoutIntent(
  businessId: string,
  planSlug: PlanSlug,
  paymentMethod: AsaasRecurringBillingType,
  subscriptionId: string,
): Promise<void> {
  const admin = createAdminClient()
  await admin
    .from('business_subscriptions')
    .update({
      asaas_subscription_id: subscriptionId,
      asaas_checkout_plan_slug: planSlug,
      asaas_checkout_payment_method: paymentMethod,
      updated_at: new Date().toISOString(),
    })
    .eq('business_id', businessId)
}

export async function clearCheckoutIntent(businessId: string): Promise<void> {
  const admin = createAdminClient()
  await admin
    .from('business_subscriptions')
    .update({
      asaas_checkout_plan_slug: null,
      asaas_checkout_payment_method: null,
      asaas_checkout_locked_at: null,
      updated_at: new Date().toISOString(),
    })
    .eq('business_id', businessId)
}

export async function acquireCheckoutLock(businessId: string): Promise<{ ok: true } | { error: string }> {
  const admin = createAdminClient()
  const now = Date.now()
  const { data: row } = await admin
    .from('business_subscriptions')
    .select('asaas_checkout_locked_at')
    .eq('business_id', businessId)
    .maybeSingle()

  const lockedAt = row?.asaas_checkout_locked_at ?? null
  if (lockedAt) {
    const lockedMs = new Date(lockedAt).getTime()
    if (!Number.isNaN(lockedMs) && now - lockedMs < CHECKOUT_LOCK_TTL_MS) {
      return { error: 'Checkout em processamento. Aguarde alguns segundos e tente novamente.' }
    }
  }

  const { error } = await admin
    .from('business_subscriptions')
    .update({
      asaas_checkout_locked_at: new Date(now).toISOString(),
      updated_at: new Date(now).toISOString(),
    })
    .eq('business_id', businessId)

  if (error) {
    return { error: 'Não foi possível iniciar o checkout. Tente novamente.' }
  }

  return { ok: true }
}

export async function releaseCheckoutLock(businessId: string): Promise<void> {
  const admin = createAdminClient()
  await admin
    .from('business_subscriptions')
    .update({
      asaas_checkout_locked_at: null,
      updated_at: new Date().toISOString(),
    })
    .eq('business_id', businessId)
}

export async function cleanupAllOrphanCheckoutSubscriptions(input: {
  businessId: string
  customerId: string
  keepSubscriptionId?: string | null
}): Promise<{ error: string } | null> {
  if (!getAsaasConfig()) return null

  const subscriptions = await listAsaasCustomerSubscriptions(input.customerId)

  for (const sub of subscriptions) {
    if (input.keepSubscriptionId && sub.id === input.keepSubscriptionId) continue
    const parsed = parseAsaasExternalReference(sub.externalReference)
    if (parsed?.businessId !== input.businessId) continue
    if (!isSubscriptionUsableStatus(sub)) continue

    const hasPaid = await subscriptionHasConfirmedPayment(sub.id)
    if (hasPaid) continue

    const pendingPayments = await listAsaasSubscriptionPendingPayments(sub.id)
    for (const payment of pendingPayments) {
      await deleteAsaasPayment(payment.id)
    }

    await deleteAsaasSubscription(sub.id)
  }

  return null
}

export async function cleanupOrphanCheckoutSubscriptions(input: {
  businessId: string
  planSlug: PlanSlug
  customerId: string
  keepSubscriptionId?: string | null
}): Promise<{ error: string } | null> {
  if (!getAsaasConfig()) return null

  const subscriptions = await listAsaasCustomerSubscriptions(input.customerId)

  for (const sub of subscriptions) {
    if (input.keepSubscriptionId && sub.id === input.keepSubscriptionId) continue
    if (!externalReferenceMatchesIntent(sub.externalReference, input.businessId, input.planSlug)) continue
    if (!isSubscriptionUsableStatus(sub)) continue

    const hasPaid = await subscriptionHasConfirmedPayment(sub.id)
    if (hasPaid) continue

    const pendingPayments = await listAsaasSubscriptionPendingPayments(sub.id)
    for (const payment of pendingPayments) {
      await deleteAsaasPayment(payment.id)
    }

    await deleteAsaasSubscription(sub.id)
  }

  return null
}

async function buildReuseResult(
  subscriptionId: string,
  paymentMethod: AsaasRecurringBillingType,
): Promise<CheckoutIntentResult> {
  if (paymentMethod === 'PIX') {
    const resolved = await resolvePixCheckoutResult({ subscriptionId })
    if ('error' in resolved) {
      return { action: 'blocked', message: resolved.error }
    }
    return {
      action: 'reuse',
      subscriptionId,
      paymentMethod,
      pix: resolved.pix,
      paymentUrl: resolved.paymentUrl ?? null,
    }
  }

  const paymentUrl = await getAsaasSubscriptionCheckoutUrl(subscriptionId, { isCheckoutFlow: true })
  if (!paymentUrl) {
    return {
      action: 'blocked',
      message:
        'Há uma cobrança pendente, mas o link ainda não está disponível. Aguarde alguns segundos e tente novamente.',
    }
  }

  return {
    action: 'reuse',
    subscriptionId,
    paymentMethod,
    paymentUrl,
  }
}

export async function resolvePendingCheckoutIntent(input: {
  businessId: string
  planSlug: PlanSlug
  requestedMethod: AsaasRecurringBillingType
  replacePendingCheckout?: boolean
  customerId?: string | null
}): Promise<CheckoutIntentResult> {
  if (!getAsaasConfig()) {
    return { action: 'create' }
  }

  await expireAsaasPendingCheckoutIfNeeded(input.businessId)
  await reconcilePendingCheckoutWithAsaas(input.businessId)

  const admin = createAdminClient()
  const { data: subRow } = await admin
    .from('business_subscriptions')
    .select(
      `
      asaas_customer_id,
      asaas_subscription_id,
      asaas_checkout_plan_slug,
      asaas_checkout_payment_method,
      plan:subscription_plans ( slug )
    `,
    )
    .eq('business_id', input.businessId)
    .maybeSingle()

  const storedPlanSlug = parseStoredPlanSlug(subRow?.plan)
  const customerId = input.customerId ?? subRow?.asaas_customer_id ?? null

  if (!customerId) {
    return { action: 'create' }
  }

  const pendingForTarget = await findPendingSubscriptionForIntent({
    businessId: input.businessId,
    planSlug: input.planSlug,
    customerId,
    storedSubscriptionId: subRow?.asaas_subscription_id ?? null,
    storedCheckoutPlanSlug: subRow?.asaas_checkout_plan_slug ?? null,
    storedCheckoutPaymentMethod: subRow?.asaas_checkout_payment_method ?? null,
  })

  const pendingMatch =
    (pendingForTarget
      ? {
          subscriptionId: pendingForTarget.subscriptionId,
          paymentMethod: pendingForTarget.paymentMethod,
          planSlug: input.planSlug,
        }
      : null) ??
    (await findAnyPendingCheckoutForBusiness({
      businessId: input.businessId,
      customerId,
      storedSubscriptionId: subRow?.asaas_subscription_id ?? null,
      storedCheckoutPlanSlug: subRow?.asaas_checkout_plan_slug ?? null,
      storedCheckoutPaymentMethod: subRow?.asaas_checkout_payment_method ?? null,
    }))

  const pending = pendingMatch
    ? {
        subscriptionId: pendingMatch.subscriptionId,
        paymentMethod: pendingMatch.paymentMethod,
      }
    : null
  const pendingPlanSlug = pendingMatch?.planSlug ?? null

  const hasConfirmedPayment = pending
    ? await subscriptionHasConfirmedPayment(pending.subscriptionId)
    : false

  const decision = decideCheckoutIntent({
    targetPlanSlug: input.planSlug,
    storedPlanSlug,
    requestedMethod: input.requestedMethod,
    replacePendingCheckout: Boolean(input.replacePendingCheckout),
    pending,
    pendingPlanSlug,
    subscriptionHasConfirmedPayment: hasConfirmedPayment,
  })

  if (decision.action === 'blocked') {
    return { action: 'blocked', message: decision.message }
  }

  if (decision.action === 'replace_required' && pending) {
    return {
      action: 'replace_required',
      subscriptionId: pending.subscriptionId,
      currentMethod: pending.paymentMethod,
      requestedMethod: input.requestedMethod,
    }
  }

  if (decision.action === 'reuse' && pending) {
    await syncCanonicalSubscriptionToDb(
      admin,
      input.businessId,
      pending.subscriptionId,
      input.planSlug,
      pending.paymentMethod,
    )
    return buildReuseResult(pending.subscriptionId, pending.paymentMethod)
  }

  if (decision.action === 'create' && input.replacePendingCheckout && pending) {
    const cleanupError = await cleanupAllOrphanCheckoutSubscriptions({
      businessId: input.businessId,
      customerId,
      keepSubscriptionId: null,
    })
    if (cleanupError) return { action: 'blocked', message: cleanupError.error }

    await admin
      .from('business_subscriptions')
      .update({
        asaas_subscription_id: null,
        asaas_checkout_plan_slug: null,
        asaas_checkout_payment_method: null,
        updated_at: new Date().toISOString(),
      })
      .eq('business_id', input.businessId)
  }

  return { action: 'create' }
}

export async function getPendingCheckoutPreview(input: {
  businessId: string
  planSlug: PlanSlug
}): Promise<PendingCheckoutPreview | null> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return null

  const admin = createAdminClient()
  const { data: business } = await admin
    .from('businesses')
    .select('id, user_id')
    .eq('id', input.businessId)
    .maybeSingle()

  if (!business || business.user_id !== user.id) return null

  await reconcilePendingCheckoutWithAsaas(input.businessId)

  const { data: subRow } = await admin
    .from('business_subscriptions')
    .select(
      `
      asaas_customer_id,
      asaas_subscription_id,
      asaas_checkout_plan_slug,
      asaas_checkout_payment_method,
      asaas_pending_checkout_at,
      plan:subscription_plans ( slug )
    `,
    )
    .eq('business_id', input.businessId)
    .maybeSingle()

  if (!subRow?.asaas_customer_id) return null

  let pendingMatch = await findAnyPendingCheckoutForBusiness({
    businessId: input.businessId,
    customerId: subRow.asaas_customer_id,
    storedSubscriptionId: subRow.asaas_subscription_id ?? null,
    storedCheckoutPlanSlug: subRow.asaas_checkout_plan_slug ?? null,
    storedCheckoutPaymentMethod: subRow.asaas_checkout_payment_method ?? null,
  })

  if (!pendingMatch) return null

  return {
    pendingPlanSlug: pendingMatch.planSlug,
    paymentMethod: pendingMatch.paymentMethod,
    subscriptionId: pendingMatch.subscriptionId,
    hoursLeft: computeCheckoutHoursLeft(subRow.asaas_pending_checkout_at),
  }
}

export async function replacePendingPlanCheckout(input: {
  businessId: string
  planSlug: PlanSlug
}): Promise<{ ok: true } | { error: string }> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Faça login para continuar.' }

  const admin = createAdminClient()
  const { data: business } = await admin
    .from('businesses')
    .select('id, user_id')
    .eq('id', input.businessId)
    .maybeSingle()

  if (!business || business.user_id !== user.id) {
    return { error: 'Sem permissão para este negócio.' }
  }

  const { data: subRow } = await admin
    .from('business_subscriptions')
    .select('asaas_customer_id')
    .eq('business_id', input.businessId)
    .maybeSingle()

  if (!subRow?.asaas_customer_id) {
    return { error: 'Nenhum checkout pendente encontrado.' }
  }

  const cleanupError = await cleanupAllOrphanCheckoutSubscriptions({
    businessId: input.businessId,
    customerId: subRow.asaas_customer_id,
    keepSubscriptionId: null,
  })
  if (cleanupError) return cleanupError

  await admin
    .from('business_subscriptions')
    .update({
      asaas_subscription_id: null,
      asaas_checkout_plan_slug: null,
      asaas_checkout_payment_method: null,
      asaas_pending_checkout_at: null,
      updated_at: new Date().toISOString(),
    })
    .eq('business_id', input.businessId)

  return { ok: true }
}
