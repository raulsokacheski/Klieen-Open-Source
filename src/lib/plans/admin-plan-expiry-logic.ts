import type { PlanSlug } from '@/lib/plans/types'

function isSubscriptionExpired(expiresAt: string | null | undefined): boolean {
  if (!expiresAt) return false
  return new Date(expiresAt).getTime() <= Date.now()
}

export function shouldDowngradeAdminAssignedPlan(input: {
  expiresAt: string | null
  planSlug: PlanSlug | null
  assignedBy: string | null
  asaasOverdueAt: string | null
  asaasBillingCancelledAt: string | null
  trialActivatedAt: string | null
  hasPaidAsaasSubscription: boolean
}): boolean {
  if (!input.expiresAt || !isSubscriptionExpired(input.expiresAt)) return false
  if (!input.planSlug || input.planSlug === 'gratis') return false
  if (!input.assignedBy) return false
  if (input.asaasOverdueAt || input.asaasBillingCancelledAt) return false
  if (input.trialActivatedAt) return false
  if (input.hasPaidAsaasSubscription) return false
  return true
}
