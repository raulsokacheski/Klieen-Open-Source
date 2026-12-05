import test from 'node:test'
import assert from 'node:assert/strict'
import { subscriptionNotesIndicateAsaasBilling } from '@/lib/billing/asaas/trial-billing-state'

test('subscriptionNotesIndicateAsaasBilling — asaas_cancelled', () => {
  assert.equal(subscriptionNotesIndicateAsaasBilling('asaas_cancelled'), true)
})

test('subscriptionNotesIndicateAsaasBilling — pro_trial_onboarding', () => {
  assert.equal(subscriptionNotesIndicateAsaasBilling('pro_trial_onboarding'), false)
})

test('subscriptionNotesIndicateAsaasBilling — asaas_paid_pro', () => {
  assert.equal(subscriptionNotesIndicateAsaasBilling('asaas_paid_pro'), true)
})
