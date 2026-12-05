import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  decideCheckoutIntent,
  isCheckoutLockStale,
  isSubscriptionUsableStatus,
  mapAsaasBillingTypeToMethod,
} from '@/lib/billing/asaas/checkout-guard-logic'

describe('mapAsaasBillingTypeToMethod', () => {
  it('mapeia PIX e cartão', () => {
    assert.equal(mapAsaasBillingTypeToMethod('PIX'), 'PIX')
    assert.equal(mapAsaasBillingTypeToMethod('CREDIT_CARD'), 'CREDIT_CARD')
    assert.equal(mapAsaasBillingTypeToMethod('DEBIT_CARD'), 'CREDIT_CARD')
    assert.equal(mapAsaasBillingTypeToMethod(null), null)
  })
})

describe('isSubscriptionUsableStatus', () => {
  it('rejeita inativa, expirada ou deletada', () => {
    assert.equal(isSubscriptionUsableStatus({ deleted: true, status: 'ACTIVE' }), false)
    assert.equal(isSubscriptionUsableStatus({ deleted: false, status: 'INACTIVE' }), false)
    assert.equal(isSubscriptionUsableStatus({ deleted: false, status: 'EXPIRED' }), false)
    assert.equal(isSubscriptionUsableStatus({ deleted: false, status: 'ACTIVE' }), true)
  })
})

describe('decideCheckoutIntent', () => {
  const pendingPix = { subscriptionId: 'sub_1', paymentMethod: 'PIX' as const }

  it('reutiliza quando mesmo plano e mesmo método pendente', () => {
    assert.deepEqual(
      decideCheckoutIntent({
        targetPlanSlug: 'pro',
        storedPlanSlug: 'gratis',
        requestedMethod: 'PIX',
        replacePendingCheckout: false,
        pending: pendingPix,
        pendingPlanSlug: 'pro',
        subscriptionHasConfirmedPayment: false,
      }),
      { action: 'reuse' },
    )
  })

  it('exige troca explícita ao mudar Pix para cartão', () => {
    assert.deepEqual(
      decideCheckoutIntent({
        targetPlanSlug: 'pro',
        storedPlanSlug: 'gratis',
        requestedMethod: 'CREDIT_CARD',
        replacePendingCheckout: false,
        pending: pendingPix,
        pendingPlanSlug: 'pro',
        subscriptionHasConfirmedPayment: false,
      }),
      { action: 'replace_required' },
    )
  })

  it('permite criar nova cobrança após confirmar troca', () => {
    assert.deepEqual(
      decideCheckoutIntent({
        targetPlanSlug: 'pro',
        storedPlanSlug: 'gratis',
        requestedMethod: 'CREDIT_CARD',
        replacePendingCheckout: true,
        pending: pendingPix,
        pendingPlanSlug: 'pro',
        subscriptionHasConfirmedPayment: false,
      }),
      { action: 'create' },
    )
  })

  it('reutiliza Pix pendente de renovação no mesmo plano', () => {
    assert.deepEqual(
      decideCheckoutIntent({
        targetPlanSlug: 'pro',
        storedPlanSlug: 'pro',
        requestedMethod: 'PIX',
        replacePendingCheckout: false,
        pending: pendingPix,
        pendingPlanSlug: 'pro',
        subscriptionHasConfirmedPayment: true,
      }),
      { action: 'reuse' },
    )
  })

  it('exige confirmação ao trocar de plano com cobrança pendente', () => {
    assert.deepEqual(
      decideCheckoutIntent({
        targetPlanSlug: 'pro',
        storedPlanSlug: 'gratis',
        requestedMethod: 'PIX',
        replacePendingCheckout: false,
        pending: pendingPix,
        pendingPlanSlug: 'basico',
        subscriptionHasConfirmedPayment: false,
      }),
      { action: 'replace_required' },
    )
  })

  it('permite novo plano após confirmar cancelamento da cobrança anterior', () => {
    assert.deepEqual(
      decideCheckoutIntent({
        targetPlanSlug: 'pro',
        storedPlanSlug: 'gratis',
        requestedMethod: 'PIX',
        replacePendingCheckout: true,
        pending: pendingPix,
        pendingPlanSlug: 'basico',
        subscriptionHasConfirmedPayment: false,
      }),
      { action: 'create' },
    )
  })

  it('bloqueia checkout quando plano pago já está ativo', () => {
    const result = decideCheckoutIntent({
      targetPlanSlug: 'pro',
      storedPlanSlug: 'pro',
      requestedMethod: 'PIX',
      replacePendingCheckout: false,
      pending: null,
      pendingPlanSlug: null,
      subscriptionHasConfirmedPayment: true,
    })
    assert.equal(result.action, 'blocked')
  })

  it('permite create quando não há pendência', () => {
    assert.deepEqual(
      decideCheckoutIntent({
        targetPlanSlug: 'pro',
        storedPlanSlug: 'gratis',
        requestedMethod: 'PIX',
        replacePendingCheckout: false,
        pending: null,
        pendingPlanSlug: null,
        subscriptionHasConfirmedPayment: false,
      }),
      { action: 'create' },
    )
  })
})

describe('isCheckoutLockStale', () => {
  it('considera lock expirado após TTL', () => {
    const now = Date.now()
    const ttl = 120_000
    assert.equal(isCheckoutLockStale(null, now, ttl), true)
    assert.equal(isCheckoutLockStale(new Date(now - ttl - 1).toISOString(), now, ttl), true)
    assert.equal(isCheckoutLockStale(new Date(now - 30_000).toISOString(), now, ttl), false)
  })
})
