import test from 'node:test'
import assert from 'node:assert/strict'
import {
  shouldShowCancelFlash,
  shouldShowReactivateFlash,
} from '@/lib/billing/asaas/plan-settings-flash-logic'

const gratisBusiness = {
  storedPlanSlug: 'gratis' as const,
  planName: 'Grátis',
  billingCancelledAt: null,
  scheduledPlanSlug: null,
}

const basicActive = {
  storedPlanSlug: 'basico' as const,
  planName: 'Básico',
  billingCancelledAt: null,
  scheduledPlanSlug: null,
}

test('shouldShowReactivateFlash — oculta quando plano já é Grátis', () => {
  assert.equal(shouldShowReactivateFlash('Básico', [gratisBusiness]), false)
})

test('shouldShowReactivateFlash — exibe com assinatura paga ativa', () => {
  assert.equal(shouldShowReactivateFlash('Básico', [basicActive]), true)
})

test('shouldShowCancelFlash — oculta quando plano já é Grátis', () => {
  assert.equal(shouldShowCancelFlash('Básico', [gratisBusiness]), false)
})
