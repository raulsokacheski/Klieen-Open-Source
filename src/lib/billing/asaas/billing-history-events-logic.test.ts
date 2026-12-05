import test from 'node:test'
import assert from 'node:assert/strict'

import { mergeBillingEventRowsIntoPaymentHistory } from '@/lib/billing/asaas/billing-history-events-logic'
import type { BillingPaymentRow } from '@/lib/billing/asaas/billing-payment-types'

const formatLongDate = (iso: string | null | undefined) => (iso ? '21 de junho de 2026' : null)

const paidUpgrade: BillingPaymentRow = {
  id: 'pay_1',
  valueLabel: 'R$ 40,00',
  status: 'CONFIRMED',
  statusLabel: 'Pago',
  dueDateLabel: null,
  paymentDateLabel: '21 de junho de 2026',
  description: 'Upgrade proporcional Pro → Clínica',
  isPending: false,
  canCancel: false,
  occurredAt: '2026-06-21T12:00:00.000Z',
}

test('mergeBillingEventRowsIntoPaymentHistory — adiciona linha de downgrade agendado', () => {
  const rows = mergeBillingEventRowsIntoPaymentHistory([paidUpgrade], {
    businessId: 'biz-1',
    billingCancelledAt: null,
    planName: 'Clínica',
    scheduledPlanSlug: 'basico',
    scheduledPlanName: 'Básico',
    scheduledPlanChangeAt: '2026-06-21T15:00:00.000Z',
    accessUntilLabel: '21 de julho de 2026',
    formatLongDate,
  })

  assert.equal(rows.length, 2)
  assert.equal(rows[0]?.status, 'DOWNGRADE_SCHEDULED')
  assert.equal(rows[0]?.statusLabel, 'Downgrade agendado')
  assert.match(rows[0]?.description ?? '', /Clínica → Básico/)
  assert.match(rows[0]?.valueLabel ?? '', /R\$\s*39,90/)
})

test('mergeBillingEventRowsIntoPaymentHistory — adiciona linha de cupom meses grátis', () => {
  const rows = mergeBillingEventRowsIntoPaymentHistory([], {
    businessId: 'biz-1',
    billingCancelledAt: null,
    planName: 'Pro',
    scheduledPlanSlug: null,
    scheduledPlanName: null,
    scheduledPlanChangeAt: null,
    accessUntilLabel: null,
    formatLongDate,
    freeMonthsCouponRedemptions: [
      {
        id: 'red-1',
        planSlug: 'pro',
        status: 'active',
        redeemedAt: '2026-06-21T15:00:00.000Z',
        snapshot: {
          code: 'VERAO2026',
          benefit_type: 'free_months',
          benefit_amount: 0,
          duration_months: 3,
          name: 'Verão 2026',
        },
      },
    ],
  })

  assert.equal(rows.length, 1)
  assert.equal(rows[0]?.status, 'COUPON_FREE_MONTHS')
  assert.equal(rows[0]?.statusLabel, 'Período grátis')
  assert.equal(rows[0]?.valueLabel, 'R$ 0,00')
  assert.match(rows[0]?.description ?? '', /VERAO2026/)
  assert.match(rows[0]?.description ?? '', /3 Meses Grátis/)
  assert.match(rows[0]?.description ?? '', /Pro/)
})

test('mergeBillingEventRowsIntoPaymentHistory — não duplica se cobrança Asaas já visível', () => {
  const asaasDowngradeRow: BillingPaymentRow = {
    id: 'pay_downgrade',
    valueLabel: 'R$ 39,90',
    status: 'PENDING',
    statusLabel: 'Renovação agendada',
    dueDateLabel: '21 de julho de 2026',
    paymentDateLabel: null,
    description: 'KLIEEN Básico — VIP (downgrade agendado a partir de 21/07/2026)',
    isPending: true,
    canCancel: false,
    occurredAt: '2026-07-21',
  }

  const rows = mergeBillingEventRowsIntoPaymentHistory([paidUpgrade, asaasDowngradeRow], {
    businessId: 'biz-1',
    billingCancelledAt: null,
    planName: 'Clínica',
    scheduledPlanSlug: 'basico',
    scheduledPlanName: 'Básico',
    scheduledPlanChangeAt: '2026-06-21T15:00:00.000Z',
    accessUntilLabel: '21 de julho de 2026',
    formatLongDate,
  })

  assert.equal(rows.length, 2)
  assert.ok(!rows.some((row) => row.status === 'DOWNGRADE_SCHEDULED'))
})
