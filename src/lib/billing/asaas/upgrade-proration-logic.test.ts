import test from 'node:test'
import assert from 'node:assert/strict'
import {
  resolveCurrentPlanSlugForBillingChange,
  shouldPreserveSubscriptionIdForUpgradeReplace,
} from '@/lib/billing/asaas/upgrade-proration-logic'

test('resolveCurrentPlanSlugForBillingChange — prioriza plano armazenado no DB', () => {
  assert.equal(
    resolveCurrentPlanSlugForBillingChange({
      storedPlanSlug: 'pro',
      parsedPlanSlug: 'basico',
    }),
    'pro',
  )
})

test('resolveCurrentPlanSlugForBillingChange — fallback para parsed quando stored gratis', () => {
  assert.equal(
    resolveCurrentPlanSlugForBillingChange({
      storedPlanSlug: 'gratis',
      parsedPlanSlug: 'basico',
    }),
    'basico',
  )
})

test('shouldPreserveSubscriptionIdForUpgradeReplace — Básico para Pro', () => {
  assert.equal(
    shouldPreserveSubscriptionIdForUpgradeReplace({
      storedPlanSlug: 'basico',
      targetPlanSlug: 'pro',
    }),
    true,
  )
})

test('shouldPreserveSubscriptionIdForUpgradeReplace — mesmo plano não preserva', () => {
  assert.equal(
    shouldPreserveSubscriptionIdForUpgradeReplace({
      storedPlanSlug: 'basico',
      targetPlanSlug: 'basico',
    }),
    false,
  )
})
