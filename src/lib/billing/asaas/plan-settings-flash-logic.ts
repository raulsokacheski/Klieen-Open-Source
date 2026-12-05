import { isAsaasBillablePlan } from '@/lib/billing/asaas/constants'
import type { PlanSlug } from '@/lib/plans/types'

export type PlanSettingsFlashBusiness = {
  storedPlanSlug: PlanSlug
  planName: string
  billingCancelledAt: string | null
  scheduledPlanSlug: PlanSlug | null
}

function normalizeFlashPlanName(value: string | undefined): string | null {
  if (!value?.trim()) return null
  try {
    return decodeURIComponent(value).trim()
  } catch {
    return value.trim()
  }
}

/** Só exibe flash de reativação se ainda houver assinatura paga ativa (sem cancelamento agendado). */
export function shouldShowReactivateFlash(
  planQuery: string | undefined,
  businesses: PlanSettingsFlashBusiness[],
): boolean {
  const planName = normalizeFlashPlanName(planQuery)
  if (!planName) return false

  return businesses.some(
    (b) =>
      b.storedPlanSlug !== 'gratis' &&
      isAsaasBillablePlan(b.storedPlanSlug) &&
      b.planName === planName &&
      !b.billingCancelledAt,
  )
}

export function shouldShowCancelFlash(
  planQuery: string | undefined,
  businesses: PlanSettingsFlashBusiness[],
): boolean {
  const planName = normalizeFlashPlanName(planQuery)
  if (!planName) return false

  return businesses.some(
    (b) =>
      b.storedPlanSlug !== 'gratis' &&
      isAsaasBillablePlan(b.storedPlanSlug) &&
      b.planName === planName &&
      Boolean(b.billingCancelledAt),
  )
}

export function shouldShowDowngradeScheduledFlash(
  fromQuery: string | undefined,
  toQuery: string | undefined,
  businesses: PlanSettingsFlashBusiness[],
): boolean {
  const fromName = normalizeFlashPlanName(fromQuery)
  const toName = normalizeFlashPlanName(toQuery)
  if (!fromName || !toName) return false

  return businesses.some(
    (b) =>
      b.storedPlanSlug !== 'gratis' &&
      b.planName === fromName &&
      b.scheduledPlanSlug &&
      b.scheduledPlanSlug !== b.storedPlanSlug,
  )
}

export function shouldShowDowngradeRevertedFlash(
  planQuery: string | undefined,
  businesses: PlanSettingsFlashBusiness[],
): boolean {
  const planName = normalizeFlashPlanName(planQuery)
  if (!planName) return false

  return businesses.some(
    (b) =>
      b.storedPlanSlug !== 'gratis' &&
      isAsaasBillablePlan(b.storedPlanSlug) &&
      b.planName === planName &&
      !b.scheduledPlanSlug &&
      !b.billingCancelledAt,
  )
}
