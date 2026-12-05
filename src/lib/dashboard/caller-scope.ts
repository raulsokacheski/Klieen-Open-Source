'use server'

import { getUserBusiness } from '@/lib/actions/business'
import { getLinkedProfessionalContext } from '@/lib/actions/professionals'
import { getPDashboardOperationalScope } from '@/lib/dashboard/p-dashboard-operational-scope'
import {
  authorizeBookingListScope,
  operationalCallerFromDataScope,
  operationalCallerFromScope,
  type BookingRequestsListScopeOpts,
  type OperationalCallerCtx,
} from '@/lib/dashboard/operational-booking-scope'

/**
 * Escopo operacional (painel /p): alinhado a getPDashboardOperationalScope.
 * Convidado ou actingAsLinked → profissional vinculado.
 * Secretariado → profissionais assistidos + unidades permitidas.
 * Dono no negócio próprio → profissional selecionado no cookie (ou primeiro da equipe).
 */
export async function resolveOperationalCallerCtx(): Promise<OperationalCallerCtx | null> {
  const operational = await getPDashboardOperationalScope()
  if (!operational) return null
  return operationalCallerFromDataScope(operational.scope, operational.dataScope)
}

/**
 * Auth de listagens de agenda/pedidos: businessId só da sessão;
 * filtros de profissional/unidade do cliente autorizados pelo papel (sem cookie forçado no dono,
 * para o painel /b continuar vendo a equipe inteira quando não manda filtro).
 */
export async function resolveBookingListAuth(
  requested?: BookingRequestsListScopeOpts,
): Promise<{ businessId: string; listScope: BookingRequestsListScopeOpts } | null> {
  const operational = await getPDashboardOperationalScope()
  if (!operational) return null
  const roleCtx = operationalCallerFromScope(operational.scope)
  return {
    businessId: roleCtx.businessId,
    listScope: authorizeBookingListScope(roleCtx, requested),
  }
}

/**
 * Escopo administrativo (painel /b): dono do negócio tem visão da equipe.
 */
export async function resolveAdminCallerCtx(): Promise<OperationalCallerCtx | null> {
  const business = await getUserBusiness()
  if (business) {
    return {
      businessId: business.id,
      linkedProfId: null,
      assistedProfessionalIds: null,
      allowedLocationIds: null,
      isSecretariado: false,
    }
  }

  const linkedProf = await getLinkedProfessionalContext()
  if (linkedProf) {
    return operationalCallerFromScope({
      businessId: linkedProf.businessId,
      professionalId: linkedProf.is_temp ? null : linkedProf.professionalId,
      isSecretariado: linkedProf.is_temp,
      isScopedToProfessional: !linkedProf.is_temp,
      isLinkedProfessional: true,
      actingAsLinked: true,
      linkedProf,
    })
  }

  return null
}
