import { cache } from 'react'

import { getAccountBusinessContext } from '@/lib/actions/account-context'
import type { LinkedProfessionalContext } from '@/lib/actions/professionals'
import {
  navCountsScopeFromPDashboard,
  professionalIdsForPDashboardAgenda,
  professionalsForPDashboard,
  resolvePDashboardProfessionalId,
  type PDashboardScopeShape,
} from '@/lib/dashboard/p-dashboard-scope-rules'

export type PDashboardScope = PDashboardScopeShape & {
  ownedBusiness: Awaited<ReturnType<typeof getAccountBusinessContext>>['ownedBusiness']
}

export {
  isSecretariadoAllowedPath,
  linkedProfessionalSummary,
  navCountsScopeFromPDashboard,
  professionalIdsForPDashboardAgenda,
  professionalsForPDashboard,
  resolvePDashboardProfessionalId,
  SECRETARIADO_ALLOWED_PREFIXES,
} from '@/lib/dashboard/p-dashboard-scope-rules'

export { operationalCallerFromScope } from '@/lib/dashboard/operational-booking-scope'
export type { OperationalCallerCtx } from '@/lib/dashboard/operational-booking-scope'

const loadPDashboardScope = cache(async (): Promise<PDashboardScope | null> => {
  const accountCtx = await getAccountBusinessContext()
  const { ownedBusiness, linkedProf, actingAsLinked, isLinkedProfessional } = accountCtx

  if (!ownedBusiness && !linkedProf) return null

  const isSecretariado = Boolean(linkedProf?.is_temp)
  const businessId =
    actingAsLinked && linkedProf
      ? linkedProf.businessId
      : ownedBusiness?.id ?? linkedProf!.businessId

  const professionalId = resolvePDashboardProfessionalId({
    linkedProf,
    isSecretariado,
    isLinkedProfessional,
  })

  return {
    businessId,
    professionalId,
    isSecretariado,
    isScopedToProfessional: professionalId != null,
    isLinkedProfessional,
    actingAsLinked,
    linkedProf,
    ownedBusiness,
  }
})

export async function getPDashboardScope(): Promise<PDashboardScope | null> {
  return loadPDashboardScope()
}
