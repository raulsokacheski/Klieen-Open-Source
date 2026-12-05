import { isAsaasBillablePlan } from '@/lib/billing/asaas/constants'
import type { PlanSlug } from '@/lib/plans/types'

const SAO_PAULO_TZ = 'America/Sao_Paulo'
const EXTERNAL_REF_SEP = '|'

export function formatDayInSaoPaulo(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: SAO_PAULO_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
}

export function isBillingCycleEndActive(cycleEnd: string | null | undefined, now = new Date()): boolean {
  if (!cycleEnd || !/^\d{4}-\d{2}-\d{2}$/.test(cycleEnd)) return false
  const today = formatDayInSaoPaulo(now)
  return cycleEnd >= today
}

export type DbBillingCycleEntitlement = {
  eligible: true
  cycleStart: string
  cycleEnd: string
  source: 'db_cycle'
}

export function resolveEntitlementFromDbCycle(input: {
  billingCycleStart: string | null | undefined
  billingCycleEnd: string | null | undefined
  storedPlanSlug: PlanSlug | null
  now?: Date
}): DbBillingCycleEntitlement | null {
  if (
    !input.storedPlanSlug ||
    input.storedPlanSlug === 'gratis' ||
    !isAsaasBillablePlan(input.storedPlanSlug)
  ) {
    return null
  }

  const cycleEnd = input.billingCycleEnd?.trim()
  const cycleStart = input.billingCycleStart?.trim()
  if (!cycleEnd || !cycleStart) return null
  if (!isBillingCycleEndActive(cycleEnd, input.now)) return null

  return {
    eligible: true,
    cycleStart,
    cycleEnd,
    source: 'db_cycle',
  }
}

export function paymentMatchesBusinessExternalReference(
  externalReference: string | null | undefined,
  businessId: string,
): boolean {
  if (!externalReference?.trim()) return false
  const raw = externalReference.trim()
  const sep = raw.indexOf(EXTERNAL_REF_SEP)
  if (sep === -1) return raw === businessId
  return raw.slice(0, sep) === businessId
}

export function isConfirmedAsaasPaymentStatus(status: string | null | undefined): boolean {
  return status === 'CONFIRMED' || status === 'RECEIVED'
}

/**
 * Fim do período já pago (YYYY-MM-DD). Prioriza billing_cycle_end no DB — não avança
 * quando o Asaas recria assinatura com cobrança futura (cancelar → manter assinatura).
 */
export function pickBillingCycleEndForPaidAccess(input: {
  billingCycleEnd: string | null | undefined
  expiresAt: string | null | undefined
  nextDueDate: string | null | undefined
  now?: Date
}): string | null {
  const now = input.now

  const dbEnd = input.billingCycleEnd?.trim()
  if (dbEnd && isBillingCycleEndActive(dbEnd, now)) return dbEnd

  if (input.expiresAt) {
    const expiresDay = formatDayInSaoPaulo(new Date(input.expiresAt))
    if (isBillingCycleEndActive(expiresDay, now)) return expiresDay
  }

  const nextDue = input.nextDueDate?.trim()
  if (nextDue && isBillingCycleEndActive(nextDue, now)) return nextDue

  return dbEnd ?? nextDue ?? null
}
