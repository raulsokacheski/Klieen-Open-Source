import { NextResponse } from 'next/server'
import { isPostgresAuthEnabled } from '@/lib/auth/postgres-auth'
import { createAdminClient } from '@/lib/db-client/admin'
import { isPlanSlug } from '@/lib/plans/catalog'
import {
  applyAsaasPaymentConfirmed,
  applyAsaasPaymentOverdue,
  applyAsaasSubscriptionCancelled,
  resolveBusinessFromAsaasWebhook,
} from '@/lib/billing/asaas/lifecycle'
import { syncAsaasSubscriptionBillingTypeFromPayment } from '@/lib/billing/asaas/subscription-billing-type'

type AsaasWebhookEvent = {
  event?: string
  payment?: {
    subscription?: string
    customer?: string
    status?: string
    externalReference?: string
    billingType?: string
  }
  subscription?: {
    id?: string
    customer?: string
    externalReference?: string
    status?: string
  }
}

const PAID_EVENTS = ['PAYMENT_CONFIRMED', 'PAYMENT_RECEIVED'] as const
const CANCELLED_SUBSCRIPTION_EVENTS = ['SUBSCRIPTION_DELETED', 'SUBSCRIPTION_INACTIVATED'] as const

export async function POST(request: Request) {
  const token = request.headers.get('asaas-access-token')
  const expected = process.env.ASAAS_WEBHOOK_TOKEN?.trim()

  if (!expected || token !== expected) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  let body: AsaasWebhookEvent
  try {
    body = (await request.json()) as AsaasWebhookEvent
  } catch {
    return NextResponse.json({ error: 'Invalid payload' }, { status: 400 })
  }

  const event = body.event ?? ''

  if (event === 'PAYMENT_OVERDUE') {
    const payment = body.payment
    if (!payment) return NextResponse.json({ received: true })

    const resolved = await resolveBusinessFromAsaasWebhook({
      externalReference: payment.externalReference,
      subscriptionId: payment.subscription,
    })
    if (resolved) await applyAsaasPaymentOverdue(resolved.businessId)
    return NextResponse.json({ received: true })
  }

  if ((CANCELLED_SUBSCRIPTION_EVENTS as readonly string[]).includes(event)) {
    const subscription = body.subscription
    if (!subscription?.id) return NextResponse.json({ received: true })

    const resolved = await resolveBusinessFromAsaasWebhook({
      externalReference: subscription.externalReference,
      subscriptionId: subscription.id,
    })
    if (resolved) {
      const admin = createAdminClient()
      const { data: subRow } = await admin
        .from('business_subscriptions')
        .select('asaas_subscription_id')
        .eq('business_id', resolved.businessId)
        .maybeSingle()

      // Upgrade/downgrade: checkout já apontou para assinatura nova — ignorar DELETE da antiga.
      // Downgrade agendado: schedule-downgrade.ts atualiza asaas_subscription_id antes do DELETE.
      if (
        subRow?.asaas_subscription_id &&
        subscription.id !== subRow.asaas_subscription_id
      ) {
        return NextResponse.json({ received: true })
      }

      await applyAsaasSubscriptionCancelled(resolved.businessId)
    }
    return NextResponse.json({ received: true })
  }

  const payment = body.payment
  if (!payment) {
    return NextResponse.json({ received: true })
  }

  if (!PAID_EVENTS.includes(event as (typeof PAID_EVENTS)[number])) {
    return NextResponse.json({ received: true })
  }

  if (payment.status && payment.status !== 'CONFIRMED' && payment.status !== 'RECEIVED') {
    return NextResponse.json({ received: true })
  }

  const resolved = await resolveBusinessFromAsaasWebhook({
    externalReference: payment.externalReference,
    subscriptionId: payment.subscription,
  })

  if (!resolved) {
    return NextResponse.json({ received: true })
  }

  const { businessId, planSlug } = resolved
  if (!isPlanSlug(planSlug)) {
    return NextResponse.json({ received: true })
  }

  const admin = createAdminClient()
  const { data: subRow } = await admin
    .from('business_subscriptions')
    .select('asaas_subscription_id')
    .eq('business_id', businessId)
    .maybeSingle()

  const subscriptionId = payment.subscription ?? subRow?.asaas_subscription_id ?? null

  // Postgres deste ensaio: a forma de pagamento fica no evento. Sem PUT na API Asaas.
  if (!isPostgresAuthEnabled()) {
    await syncAsaasSubscriptionBillingTypeFromPayment({
      subscriptionId,
      paymentBillingType: payment.billingType,
    })
  }

  const result = await applyAsaasPaymentConfirmed({
    businessId,
    planSlug,
    asaasCustomerId: payment.customer,
    asaasSubscriptionId: subscriptionId,
    isSubscriptionPayment: Boolean(payment.subscription?.trim()),
  })

  if ('error' in result) {
    return NextResponse.json({ error: result.error }, { status: 500 })
  }

  return NextResponse.json({ received: true })
}
