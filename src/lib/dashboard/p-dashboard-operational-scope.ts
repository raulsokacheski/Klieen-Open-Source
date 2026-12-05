import 'server-only'

import { cookies } from 'next/headers'
import { cache } from 'react'

import { getProfessionals, type ProfessionalSummary } from '@/lib/actions/professionals'
import {
  getPDashboardScope,
  type PDashboardScope,
} from '@/lib/dashboard/p-dashboard-scope'
import {
  navCountsScopeFromPDashboard,
  professionalsForPDashboard,
} from '@/lib/dashboard/p-dashboard-scope-rules'
import {
  SELECTED_PROFESSIONAL_COOKIE,
  resolveSelectedProfessionalId,
} from '@/lib/dashboard/selected-professional-filter'

export type PDashboardDataScope = {
  businessId: string
  professionalId?: string
  professionalIds?: string[]
  locationIds?: string[]
}

export type PDashboardOperationalScope = {
  scope: PDashboardScope
  /** Profissional efetivo para queries no /p (convidado ou dono via cookie). */
  effectiveProfessionalId: string | null
  dataScope: PDashboardDataScope
  teamProfessionals: ProfessionalSummary[]
  professionals: ProfessionalSummary[]
  /** Dono no negócio próprio operando como profissional selecionado. */
  isOwnerViewingAsProfessional: boolean
  /** Visão individual (convidado ou dono com profissional selecionado). */
  isIndividualProfessionalView: boolean
  scopeLabel: string
  selectedProfessionalName: string | null
}

/** Monta escopo de dados do /p; dono usa cookie do seletor de profissional. */
export function buildPDashboardDataScope(
  scope: PDashboardScope,
  teamProfessionals: ProfessionalSummary[],
  cookieProfId: string | null,
): Pick<
  PDashboardOperationalScope,
  | 'effectiveProfessionalId'
  | 'dataScope'
  | 'professionals'
  | 'isOwnerViewingAsProfessional'
  | 'isIndividualProfessionalView'
  | 'scopeLabel'
  | 'selectedProfessionalName'
> {
  const professionals = professionalsForPDashboard(scope, teamProfessionals)
  const isOwnerOnOwnBusiness =
    Boolean(scope.ownedBusiness) &&
    !scope.actingAsLinked &&
    !scope.isLinkedProfessional &&
    !scope.isSecretariado

  let effectiveProfessionalId = scope.professionalId

  if (isOwnerOnOwnBusiness) {
    effectiveProfessionalId = resolveSelectedProfessionalId(professionals, cookieProfId)
  } else if (scope.isSecretariado && professionals.length > 0) {
    effectiveProfessionalId = resolveSelectedProfessionalId(professionals, cookieProfId)
  }

  const isOwnerViewingAsProfessional =
    isOwnerOnOwnBusiness && effectiveProfessionalId != null
  const isSecretariadoViewingSelectedProf =
    scope.isSecretariado && effectiveProfessionalId != null
  const isIndividualProfessionalView =
    scope.isScopedToProfessional ||
    isOwnerViewingAsProfessional ||
    isSecretariadoViewingSelectedProf

  const dataScope: PDashboardDataScope = isOwnerViewingAsProfessional
    ? { businessId: scope.businessId, professionalId: effectiveProfessionalId! }
    : isSecretariadoViewingSelectedProf
      ? {
          businessId: scope.businessId,
          professionalId: effectiveProfessionalId!,
          locationIds: scope.linkedProf?.agendaLocationIds ?? [],
        }
      : navCountsScopeFromPDashboard(scope)

  const selectedProfessionalName =
    effectiveProfessionalId != null
      ? professionals.find((p) => p.id === effectiveProfessionalId)?.name ?? null
      : null

  let scopeLabel: string
  if (isIndividualProfessionalView) {
    scopeLabel = 'Seus atendimentos'
  } else if (scope.isSecretariado) {
    scopeLabel = 'Equipe assistida'
  } else {
    scopeLabel =
      scope.ownedBusiness?.name ?? scope.linkedProf?.businessName ?? 'Negócio'
  }

  return {
    effectiveProfessionalId,
    dataScope,
    professionals,
    isOwnerViewingAsProfessional,
    isIndividualProfessionalView,
    scopeLabel,
    selectedProfessionalName,
  }
}

const loadPDashboardOperationalScope = cache(
  async (): Promise<PDashboardOperationalScope | null> => {
    const scope = await getPDashboardScope()
    if (!scope) return null

    const cookieStore = await cookies()
    const cookieProfId = cookieStore.get(SELECTED_PROFESSIONAL_COOKIE)?.value ?? null

    const needsTeam =
      Boolean(scope.ownedBusiness) &&
      !scope.isLinkedProfessional &&
      !scope.isSecretariado
    const teamProfessionals = needsTeam ? await getProfessionals() : []

    const built = buildPDashboardDataScope(scope, teamProfessionals, cookieProfId)

    return {
      scope,
      teamProfessionals,
      ...built,
    }
  },
)

export async function getPDashboardOperationalScope(): Promise<PDashboardOperationalScope | null> {
  return loadPDashboardOperationalScope()
}
