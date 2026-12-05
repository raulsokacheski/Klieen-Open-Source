import test from 'node:test'
import assert from 'node:assert/strict'
import {
  isBillingCycleEndActive,
  paymentMatchesBusinessExternalReference,
  pickBillingCycleEndForPaidAccess,
  resolveEntitlementFromDbCycle,
} from '@/lib/billing/asaas/billing-cycle-entitlement-logic'

test('resolveEntitlementFromDbCycle — ciclo ativo com plano pago', () => {
  const result = resolveEntitlementFromDbCycle({
    billingCycleStart: '2026-05-21',
    billingCycleEnd: '2026-06-21',
    storedPlanSlug: 'pro',
    now: new Date('2026-06-01T15:00:00-03:00'),
  })
  assert.ok(result)
  assert.equal(result?.cycleStart, '2026-05-21')
  assert.equal(result?.cycleEnd, '2026-06-21')
})

test('resolveEntitlementFromDbCycle — ciclo expirado não elegível', () => {
  const result = resolveEntitlementFromDbCycle({
    billingCycleStart: '2026-04-21',
    billingCycleEnd: '2026-05-21',
    storedPlanSlug: 'pro',
    now: new Date('2026-06-01T15:00:00-03:00'),
  })
  assert.equal(result, null)
})

test('paymentMatchesBusinessExternalReference — business id no ref', () => {
  assert.equal(
    paymentMatchesBusinessExternalReference('biz-123|pro', 'biz-123'),
    true,
  )
  assert.equal(
    paymentMatchesBusinessExternalReference('other|pro', 'biz-123'),
    false,
  )
})

test('isBillingCycleEndActive — hoje ainda dentro do ciclo', () => {
  assert.equal(isBillingCycleEndActive('2026-06-21', new Date('2026-06-21T10:00:00-03:00')), true)
})

const paidAccessNow = new Date('2026-06-21T15:00:00.000Z')

test('pickBillingCycleEndForPaidAccess — billing_cycle_end vence nextDueDate inflado do Asaas', () => {
  assert.equal(
    pickBillingCycleEndForPaidAccess({
      billingCycleEnd: '2026-07-21',
      expiresAt: '2026-09-21T23:59:59-03:00',
      nextDueDate: '2026-09-21',
      now: paidAccessNow,
    }),
    '2026-07-21',
  )
})

test('pickBillingCycleEndForPaidAccess — fallback expires_at sem âncora no DB', () => {
  assert.equal(
    pickBillingCycleEndForPaidAccess({
      billingCycleEnd: null,
      expiresAt: '2026-07-21T23:59:59-03:00',
      nextDueDate: '2026-08-21',
      now: paidAccessNow,
    }),
    '2026-07-21',
  )
})
