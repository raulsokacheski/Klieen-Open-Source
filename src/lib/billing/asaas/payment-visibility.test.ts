import test from 'node:test'
import assert from 'node:assert/strict'
import {
  formatPaymentDescriptionForDisplay,
  isPaymentDueOnOrBeforeToday,
  shouldShowPaymentInBillingHistory,
} from '@/lib/billing/asaas/payment-visibility'

test('shouldShowPaymentInBillingHistory — oculta renovação pendente longe do vencimento', () => {
  const farDue = new Date()
  farDue.setDate(farDue.getDate() + 20)
  const dueDate = farDue.toISOString().slice(0, 10)

  assert.equal(
    shouldShowPaymentInBillingHistory({
      status: 'PENDING',
      dueDate,
      billingType: 'CREDIT_CARD',
      isCheckoutFlow: false,
    }),
    false,
  )
})

test('shouldShowPaymentInBillingHistory — exibe renovação pendente dentro da janela de 5 dias', () => {
  const soonDue = new Date()
  soonDue.setDate(soonDue.getDate() + 3)
  const dueDate = soonDue.toISOString().slice(0, 10)

  assert.equal(
    shouldShowPaymentInBillingHistory({
      status: 'PENDING',
      dueDate,
      billingType: 'PIX',
      isCheckoutFlow: false,
    }),
    true,
  )
})

test('shouldShowPaymentInBillingHistory — checkout inicial sempre visível', () => {
  const farDue = new Date()
  farDue.setDate(farDue.getDate() + 30)
  const dueDate = farDue.toISOString().slice(0, 10)

  assert.equal(
    shouldShowPaymentInBillingHistory({
      status: 'PENDING',
      dueDate,
      billingType: 'PIX',
      isCheckoutFlow: true,
    }),
    true,
  )
})

test('shouldShowPaymentInBillingHistory — pagamentos confirmados sempre visíveis', () => {
  assert.equal(
    shouldShowPaymentInBillingHistory({
      status: 'CONFIRMED',
      dueDate: '2099-01-01',
      billingType: 'CREDIT_CARD',
      isCheckoutFlow: false,
    }),
    true,
  )
})

test('formatPaymentDescriptionForDisplay — encurta upgrade proporcional legado', () => {
  const long =
    'Upgrade KLIEEN Básico → Pro — Clínica Exemplo Cobrança proporcional: você já pagou o Básico (R$ 39,90) neste ciclo. Este valor (R$ 20,00) é só a diferença. · Operador Exemplo'

  assert.equal(
    formatPaymentDescriptionForDisplay(long),
    'Upgrade proporcional Básico → Pro — Clínica Exemplo',
  )
})

test('formatPaymentDescriptionForDisplay — encurta renovação pós-upgrade legada', () => {
  const long =
    'KLIEEN Pro — Clínica Exemplo: renovação mensal (R$ 59,90) a partir de 21/07/2026 após upgrade proporcional. · Operador Exemplo'

  assert.equal(
    formatPaymentDescriptionForDisplay(long),
    'KLIEEN Pro — Clínica Exemplo',
  )
})

test('isPaymentDueOnOrBeforeToday — renovação futura não vence hoje', () => {
  const farDue = new Date()
  farDue.setDate(farDue.getDate() + 20)
  const dueDate = farDue.toISOString().slice(0, 10)

  assert.equal(isPaymentDueOnOrBeforeToday(dueDate), false)
})

test('isPaymentDueOnOrBeforeToday — cobrança de hoje', () => {
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date())

  assert.equal(isPaymentDueOnOrBeforeToday(today), true)
})
