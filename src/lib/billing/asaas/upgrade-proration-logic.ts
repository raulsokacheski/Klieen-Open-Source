import { isAsaasBillablePlan } from '@/lib/billing/asaas/constants'
import { isPlanUpgrade } from '@/lib/plans/catalog'
import type { PlanSlug } from '@/lib/plans/types'

/** Plano de origem para upgrade/downgrade: DB (acesso pago) tem prioridade sobre externalReference Asaas. */
export function resolveCurrentPlanSlugForBillingChange(input: {
  storedPlanSlug: PlanSlug | null
  parsedPlanSlug: PlanSlug | null
}): PlanSlug | null {
  if (
    input.storedPlanSlug &&
    input.storedPlanSlug !== 'gratis' &&
    isAsaasBillablePlan(input.storedPlanSlug)
  ) {
    return input.storedPlanSlug
  }
  if (input.parsedPlanSlug && isAsaasBillablePlan(input.parsedPlanSlug)) {
    return input.parsedPlanSlug
  }
  return null
}

/** Ao substituir checkout pendente de plano menor, mantém assinatura ativa para calcular upgrade proporcional. */
export function shouldPreserveSubscriptionIdForUpgradeReplace(input: {
  storedPlanSlug: PlanSlug | null
  targetPlanSlug: PlanSlug
}): boolean {
  return Boolean(
    input.storedPlanSlug &&
      input.storedPlanSlug !== 'gratis' &&
      isPlanUpgrade(input.storedPlanSlug, input.targetPlanSlug),
  )
}
