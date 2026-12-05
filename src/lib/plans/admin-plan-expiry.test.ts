import assert from 'node:assert/strict'
import test from 'node:test'
import { shouldDowngradeAdminAssignedPlan } from './admin-plan-expiry-logic'

const expiredAt = new Date(Date.now() - 86_400_000).toISOString()
const futureAt = new Date(Date.now() + 86_400_000).toISOString()

test('shouldDowngradeAdminAssignedPlan — downgrade quando prazo admin venceu', () => {
  assert.equal(
    shouldDowngradeAdminAssignedPlan({
      expiresAt: expiredAt,
      planSlug: 'pro',
      assignedBy: 'admin-uuid',
      asaasOverdueAt: null,
      asaasBillingCancelledAt: null,
      trialActivatedAt: null,
      hasPaidAsaasSubscription: false,
    }),
    true,
  )
})

test('shouldDowngradeAdminAssignedPlan — não downgrade se prazo ainda válido', () => {
  assert.equal(
    shouldDowngradeAdminAssignedPlan({
      expiresAt: futureAt,
      planSlug: 'pro',
      assignedBy: 'admin-uuid',
      asaasOverdueAt: null,
      asaasBillingCancelledAt: null,
      trialActivatedAt: null,
      hasPaidAsaasSubscription: false,
    }),
    false,
  )
})

test('shouldDowngradeAdminAssignedPlan — não downgrade sem assigned_by', () => {
  assert.equal(
    shouldDowngradeAdminAssignedPlan({
      expiresAt: expiredAt,
      planSlug: 'pro',
      assignedBy: null,
      asaasOverdueAt: null,
      asaasBillingCancelledAt: null,
      trialActivatedAt: null,
      hasPaidAsaasSubscription: false,
    }),
    false,
  )
})

test('shouldDowngradeAdminAssignedPlan — não downgrade com assinatura Asaas paga', () => {
  assert.equal(
    shouldDowngradeAdminAssignedPlan({
      expiresAt: expiredAt,
      planSlug: 'pro',
      assignedBy: 'admin-uuid',
      asaasOverdueAt: null,
      asaasBillingCancelledAt: null,
      trialActivatedAt: null,
      hasPaidAsaasSubscription: true,
    }),
    false,
  )
})

test('shouldDowngradeAdminAssignedPlan — não downgrade durante trial', () => {
  assert.equal(
    shouldDowngradeAdminAssignedPlan({
      expiresAt: expiredAt,
      planSlug: 'pro',
      assignedBy: 'admin-uuid',
      asaasOverdueAt: null,
      asaasBillingCancelledAt: null,
      trialActivatedAt: new Date().toISOString(),
      hasPaidAsaasSubscription: false,
    }),
    false,
  )
})
