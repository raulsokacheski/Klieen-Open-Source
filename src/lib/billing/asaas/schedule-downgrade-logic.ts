import type { PlanSlug } from '@/lib/plans/types'
import { isPlanSlug } from '@/lib/plans/catalog'

export function resolveDowngradeCycleEnd(input: {
  nextDueDate: string | null | undefined
  billingPeriodCycleEnd: string | null | undefined
}): string | null {
  const fromPeriod = input.billingPeriodCycleEnd?.trim()
  if (fromPeriod) return fromPeriod
  const fromSub = input.nextDueDate?.trim()
  return fromSub || null
}

export function shouldApplyScheduledPlanDowngrade(input: {
  scheduledPlanSlug: string | null | undefined
  expiresAt: string | null | undefined
  storedPlanSlug: PlanSlug | null
  nowMs?: number
}): boolean {
  if (!input.scheduledPlanSlug || !isPlanSlug(input.scheduledPlanSlug)) return false
  if (!input.expiresAt || !input.storedPlanSlug) return false
  if (input.storedPlanSlug === input.scheduledPlanSlug) return false
  const nowMs = input.nowMs ?? Date.now()
  return new Date(input.expiresAt).getTime() <= nowMs
}

export function resolveEffectivePlanSlug(input: {
  storedPlanSlug: PlanSlug
  expiresAt: string | null
  scheduledPlanSlug: PlanSlug | null
  nowMs?: number
}): PlanSlug {
  const nowMs = input.nowMs ?? Date.now()
  const expired =
    input.expiresAt !== null && new Date(input.expiresAt).getTime() <= nowMs

  if (!expired) return input.storedPlanSlug
  if (input.scheduledPlanSlug) return input.scheduledPlanSlug
  return 'gratis'
}
