import test from 'node:test'
import assert from 'node:assert/strict'
import { isPlanDowngrade } from '@/lib/plans/catalog'
import {
  resolveDowngradeCycleEnd,
  resolveEffectivePlanSlug,
  shouldApplyScheduledPlanDowngrade,
} from '@/lib/billing/asaas/schedule-downgrade-logic'

test('isPlanDowngrade — pro para basico', () => {
  assert.equal(isPlanDowngrade('pro', 'basico'), true)
})

test('isPlanDowngrade — basico para pro não é downgrade', () => {
  assert.equal(isPlanDowngrade('basico', 'pro'), false)
})

test('isPlanDowngrade — mesmo plano não é downgrade', () => {
  assert.equal(isPlanDowngrade('pro', 'pro'), false)
})

test('resolveDowngradeCycleEnd — prefere cycleEnd do período', () => {
  assert.equal(
    resolveDowngradeCycleEnd({
      nextDueDate: '2026-07-01',
      billingPeriodCycleEnd: '2026-06-30',
    }),
    '2026-06-30',
  )
})

test('resolveEffectivePlanSlug — mantém plano atual antes do vencimento', () => {
  assert.equal(
    resolveEffectivePlanSlug({
      storedPlanSlug: 'pro',
      expiresAt: '2099-01-01T23:59:59.000Z',
      scheduledPlanSlug: 'basico',
      nowMs: Date.parse('2026-01-01T12:00:00.000Z'),
    }),
    'pro',
  )
})

test('resolveEffectivePlanSlug — usa plano agendado após vencimento', () => {
  assert.equal(
    resolveEffectivePlanSlug({
      storedPlanSlug: 'pro',
      expiresAt: '2026-01-01T00:00:00.000Z',
      scheduledPlanSlug: 'basico',
      nowMs: Date.parse('2026-01-02T12:00:00.000Z'),
    }),
    'basico',
  )
})

test('resolveEffectivePlanSlug — expirado sem agendamento vira gratis', () => {
  assert.equal(
    resolveEffectivePlanSlug({
      storedPlanSlug: 'pro',
      expiresAt: '2026-01-01T00:00:00.000Z',
      scheduledPlanSlug: null,
      nowMs: Date.parse('2026-01-02T12:00:00.000Z'),
    }),
    'gratis',
  )
})

test('shouldApplyScheduledPlanDowngrade — aplica após expires_at', () => {
  assert.equal(
    shouldApplyScheduledPlanDowngrade({
      scheduledPlanSlug: 'basico',
      expiresAt: '2026-01-01T00:00:00.000Z',
      storedPlanSlug: 'pro',
      nowMs: Date.parse('2026-01-02T12:00:00.000Z'),
    }),
    true,
  )
})

test('shouldApplyScheduledPlanDowngrade — não aplica antes do vencimento', () => {
  assert.equal(
    shouldApplyScheduledPlanDowngrade({
      scheduledPlanSlug: 'basico',
      expiresAt: '2099-01-01T00:00:00.000Z',
      storedPlanSlug: 'pro',
      nowMs: Date.parse('2026-01-01T12:00:00.000Z'),
    }),
    false,
  )
})

test('shouldApplyScheduledPlanDowngrade — não aplica se plan_id já é destino', () => {
  assert.equal(
    shouldApplyScheduledPlanDowngrade({
      scheduledPlanSlug: 'basico',
      expiresAt: '2026-01-01T00:00:00.000Z',
      storedPlanSlug: 'basico',
      nowMs: Date.parse('2026-01-02T12:00:00.000Z'),
    }),
    false,
  )
})
