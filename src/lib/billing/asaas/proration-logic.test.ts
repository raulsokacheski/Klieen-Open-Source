import test from 'node:test'
import assert from 'node:assert/strict'
import { calculateUpgradeProration } from '@/lib/billing/asaas/proration-logic'

test('calculateUpgradeProration — Pro para Clínica no início do ciclo', () => {
  const result = calculateUpgradeProration({
    fromPlanSlug: 'pro',
    toPlanSlug: 'clinica',
    cycleStart: '2026-05-21',
    cycleEnd: '2026-06-21',
    now: new Date('2026-05-21T12:00:00-03:00'),
  })
  assert.ok(result)
  assert.equal(result?.monthlyDiffBrl, 40)
  assert.equal(result?.amountBrl, 40)
})

test('calculateUpgradeProration — Básico para Pro no início do ciclo', () => {
  const result = calculateUpgradeProration({
    fromPlanSlug: 'basico',
    toPlanSlug: 'pro',
    cycleStart: '2026-05-21',
    cycleEnd: '2026-06-21',
    now: new Date('2026-05-21T12:00:00-03:00'),
  })
  assert.ok(result)
  assert.equal(result?.monthlyDiffBrl, 20)
  assert.equal(result?.amountBrl, 20)
})

test('calculateUpgradeProration — encadeado no meio do ciclo', () => {
  const result = calculateUpgradeProration({
    fromPlanSlug: 'pro',
    toPlanSlug: 'clinica',
    cycleStart: '2026-05-21',
    cycleEnd: '2026-06-21',
    now: new Date('2026-06-05T12:00:00-03:00'),
  })
  assert.ok(result)
  assert.equal(result?.monthlyDiffBrl, 40)
  assert.ok(result!.amountBrl > 0)
  assert.ok(result!.amountBrl < 40)
})
