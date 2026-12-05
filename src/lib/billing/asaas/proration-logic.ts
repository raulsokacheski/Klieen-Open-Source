import { PLAN_CATALOG, isPlanUpgrade as isPlanUpgradeByPrice } from '@/lib/plans/catalog'
import type { PlanSlug } from '@/lib/plans/types'
import { isAsaasBillablePlan } from '@/lib/billing/asaas/constants'

const SAO_PAULO_TZ = 'America/Sao_Paulo'

/** Valor mensal cobrável (BRL) — espelha checkout. */
export function resolvePlanMonthlyPriceBrl(planSlug: PlanSlug): number {
  return PLAN_CATALOG[planSlug].priceCents / 100
}

export function isPlanUpgrade(fromSlug: PlanSlug, toSlug: PlanSlug): boolean {
  if (!isAsaasBillablePlan(fromSlug) || !isAsaasBillablePlan(toSlug)) return false
  return isPlanUpgradeByPrice(fromSlug, toSlug)
}

function formatDayInSaoPaulo(date: Date): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: SAO_PAULO_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date)
}

function parseAsaasDate(dateStr: string): Date {
  return new Date(`${dateStr}T12:00:00-03:00`)
}

function calendarDaysBetween(startDay: string, endDay: string): number {
  const startMs = parseAsaasDate(startDay).getTime()
  const endMs = parseAsaasDate(endDay).getTime()
  if (endMs <= startMs) return 0
  return Math.round((endMs - startMs) / (24 * 60 * 60 * 1000))
}

function subtractOneCalendarMonth(day: string): string {
  const [y, m, d] = day.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d, 12))
  date.setUTCMonth(date.getUTCMonth() - 1)
  return date.toISOString().slice(0, 10)
}

export type UpgradeProrationResult = {
  amountBrl: number
  daysRemaining: number
  daysInCycle: number
  fromPlanSlug: PlanSlug
  toPlanSlug: PlanSlug
  cycleStart: string
  cycleEnd: string
  monthlyDiffBrl: number
  fromMonthlyBrl: number
  toMonthlyBrl: number
}

/**
 * Upgrade proporcional: paga só (dias restantes / ciclo) × (preço novo − preço atual).
 */
export function calculateUpgradeProration(input: {
  fromPlanSlug: PlanSlug
  toPlanSlug: PlanSlug
  cycleStart: string
  cycleEnd: string
  now?: Date
  sourcePlanPaidInCurrentCycle?: boolean
}): UpgradeProrationResult | null {
  if (input.sourcePlanPaidInCurrentCycle === false) return null
  if (!isPlanUpgrade(input.fromPlanSlug, input.toPlanSlug)) return null

  const fromPrice = resolvePlanMonthlyPriceBrl(input.fromPlanSlug)
  const toPrice = resolvePlanMonthlyPriceBrl(input.toPlanSlug)
  const monthlyDiff = Math.round((toPrice - fromPrice) * 100) / 100
  if (monthlyDiff <= 0) return null

  const today = formatDayInSaoPaulo(input.now ?? new Date())
  const daysInCycle = Math.max(1, calendarDaysBetween(input.cycleStart, input.cycleEnd))
  const rawRemaining = calendarDaysBetween(today, input.cycleEnd)
  const daysRemaining =
    rawRemaining > 0
      ? Math.min(daysInCycle, rawRemaining)
      : today === input.cycleEnd
        ? 1
        : 0

  if (daysRemaining <= 0) return null

  const raw = (daysRemaining / daysInCycle) * monthlyDiff
  const amountBrl = Math.round(raw * 100) / 100
  if (amountBrl <= 0) return null

  return {
    amountBrl,
    daysRemaining,
    daysInCycle,
    fromPlanSlug: input.fromPlanSlug,
    toPlanSlug: input.toPlanSlug,
    cycleStart: input.cycleStart,
    cycleEnd: input.cycleEnd,
    monthlyDiffBrl: monthlyDiff,
    fromMonthlyBrl: fromPrice,
    toMonthlyBrl: toPrice,
  }
}

export function inferCycleStartFromEnd(cycleEnd: string, lastPaidDueDate?: string | null): string {
  if (lastPaidDueDate && /^\d{4}-\d{2}-\d{2}$/.test(lastPaidDueDate)) {
    if (calendarDaysBetween(lastPaidDueDate, cycleEnd) >= 1) {
      return lastPaidDueDate
    }
  }
  return subtractOneCalendarMonth(cycleEnd)
}

export function formatTodaySaoPaulo(now = new Date()): string {
  return formatDayInSaoPaulo(now)
}
