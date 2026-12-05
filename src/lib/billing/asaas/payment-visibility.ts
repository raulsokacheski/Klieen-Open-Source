import { klieenBillingLegalName } from '@/lib/billing/klieen-billing-disclosure'
import { ASAAS_MANUAL_PAY_WINDOW_DAYS } from '@/lib/billing/asaas/constants'
import { isPendingPaymentStatus } from '@/lib/billing/asaas/payment-labels'

const SAO_PAULO_TZ = 'America/Sao_Paulo'

const AUTO_BILLING_TYPES = new Set(['CREDIT_CARD', 'DEBIT_CARD'])

export type PaymentManualActionInput = {
  status: string
  dueDate: string | null
  billingType: string | null
  isCheckoutFlow: boolean
}

export function isAutoBillingType(billingType: string | null | undefined): boolean {
  if (!billingType) return false
  return AUTO_BILLING_TYPES.has(billingType)
}

export function daysUntilDueDate(dueDate: string | null | undefined, now = new Date()): number | null {
  if (!dueDate) return null

  const fmt = (d: Date) =>
    new Intl.DateTimeFormat('en-CA', {
      timeZone: SAO_PAULO_TZ,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(d)

  const dueDay = fmt(new Date(dueDate.length === 10 ? `${dueDate}T12:00:00` : dueDate))
  const nowDay = fmt(now)
  if (dueDay === nowDay) return 0

  const dueMs = new Date(`${dueDay}T12:00:00`).getTime()
  const nowMs = new Date(`${nowDay}T12:00:00`).getTime()
  return Math.ceil((dueMs - nowMs) / (24 * 60 * 60 * 1000))
}

/** Exibe link/botão de pagamento manual (PIX, boleto, checkout inicial). */
export function paymentRequiresManualPayAction(input: PaymentManualActionInput): boolean {
  if (input.status === 'OVERDUE') return true

  if (!isPendingPaymentStatus(input.status)) return false

  // 1ª cobrança pendente no checkout — inclui cartão (invoiceUrl com formulário).
  if (input.isCheckoutFlow) return true

  if (isAutoBillingType(input.billingType)) return false

  const days = daysUntilDueDate(input.dueDate)
  if (days === null) return false

  return days <= ASAAS_MANUAL_PAY_WINDOW_DAYS
}

/** Parcela já vencendo (hoje ou atrasada). Renovações futuras da assinatura retornam false. */
export function isPaymentDueOnOrBeforeToday(
  dueDate: string | null | undefined,
  now = new Date(),
): boolean {
  const days = daysUntilDueDate(dueDate, now)
  if (days === null) return true
  return days <= 0
}

export type PaymentHistoryVisibilityInput = {
  status: string
  dueDate: string | null
  billingType: string | null
  isCheckoutFlow: boolean
}

/** Oculta renovações futuras no histórico até a janela de pagamento (5 dias antes do vencimento). */
export function shouldShowPaymentInBillingHistory(input: PaymentHistoryVisibilityInput): boolean {
  if (input.status === 'OVERDUE') return true
  if (!isPendingPaymentStatus(input.status)) return true
  if (input.isCheckoutFlow) return true

  const days = daysUntilDueDate(input.dueDate)
  if (days === null) return true

  return days <= ASAAS_MANUAL_PAY_WINDOW_DAYS
}

/** Encurta descrições legadas longas já gravadas no Asaas. */
export function formatPaymentDescriptionForDisplay(description: string | null | undefined): string {
  if (!description?.trim()) return 'Assinatura KLIEEN'

  const text = description.trim()
  const legalName = klieenBillingLegalName()
  const merchantSuffix = legalName && text.includes(legalName) ? ` · ${legalName}` : ''

  if (text.includes('Cobrança proporcional:')) {
    const match = text.match(/Upgrade KLIEEN (.+?) → (.+?) — ([^·]+?)(?:\s+Cobrança|\s·|$)/)
    if (match) {
      return `Upgrade proporcional ${match[1]} → ${match[2]} — ${match[3].trim()}${merchantSuffix}`
    }
  }

  const renewalLong = text.match(/^(KLIEEN .+?) — (.+?): renovação mensal/)
  if (renewalLong) {
    return `${renewalLong[1]} — ${renewalLong[2].trim()}${merchantSuffix}`
  }

  return text
}
