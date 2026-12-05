import type { LinkedProfessionalContext } from '@/lib/actions/professionals'
import type { ProfessionalSummary } from '@/lib/actions/professionals'
import {
  isSecretariadoPathAllowed,
  SECRETARIADO_ALLOWED_PREFIXES,
  type SecretariadoPermissions,
} from '@/lib/secretariado/permissions'

export type { SecretariadoPermissions } from '@/lib/secretariado/permissions'
export { SECRETARIADO_ALLOWED_PREFIXES, isSecretariadoPathAllowed }

export function isSecretariadoAllowedPath(
  pathname: string,
  permissions?: SecretariadoPermissions | null,
): boolean {
  if (permissions) {
    return isSecretariadoPathAllowed(pathname, permissions)
  }
  return SECRETARIADO_ALLOWED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  )
}

export type PDashboardScopeShape = {
  businessId: string
  professionalId: string | null
  isSecretariado: boolean
  isScopedToProfessional: boolean
  isLinkedProfessional: boolean
  actingAsLinked: boolean
  linkedProf: LinkedProfessionalContext | null
}

/**
 * Escopo por profissional no /p (servidor): convidado (actingAsLinked ou sem negócio próprio).
 * Dono no próprio negócio: escopo efetivo via cookie (ver p-dashboard-operational-scope).
 * Convidado (actingAsLinked ou sem negócio próprio): restrito ao profissional vinculado.
 */
export function resolvePDashboardProfessionalId(input: {
  linkedProf: LinkedProfessionalContext | null
  isSecretariado: boolean
  isLinkedProfessional: boolean
}): string | null {
  const { linkedProf, isSecretariado, isLinkedProfessional } = input
  if (isSecretariado || !linkedProf || !isLinkedProfessional) return null
  return linkedProf.professionalId
}

export function linkedProfessionalSummary(linkedProf: LinkedProfessionalContext): ProfessionalSummary {
  return {
    id: linkedProf.professionalId,
    name: linkedProf.professionalName,
    profession: linkedProf.profession,
    practice_areas: linkedProf.practice_areas,
    specialty: linkedProf.specialty,
    avatar_url: linkedProf.avatarUrl,
  }
}

/** Profissionais expostos no /p — equipe completa só para dono no negócio próprio. */
export function professionalsForPDashboard(
  scope: PDashboardScopeShape,
  team: ProfessionalSummary[],
): ProfessionalSummary[] {
  if (scope.isSecretariado && scope.linkedProf) {
    return scope.linkedProf.assistedProfessionals
  }
  if (scope.isLinkedProfessional && scope.linkedProf) {
    return [linkedProfessionalSummary(scope.linkedProf)]
  }
  return team
}

/** IDs de profissionais para metadados de agenda (serviços, rotação, etc.). */
export function professionalIdsForPDashboardAgenda(
  scope: PDashboardScopeShape,
  allActiveIds: string[],
): string[] {
  if (scope.isSecretariado && scope.linkedProf) {
    return scope.linkedProf.assistedProfessionals.map((p) => p.id)
  }
  if (scope.professionalId) {
    return [scope.professionalId]
  }
  return allActiveIds
}

/** Escopo compartilhado para badges do menu (check-in, solicitações). */
export function navCountsScopeFromPDashboard(scope: PDashboardScopeShape): {
  businessId: string
  professionalId?: string
  professionalIds?: string[]
  locationIds?: string[]
} {
  const { businessId, professionalId, isSecretariado, linkedProf } = scope

  if (isSecretariado) {
    return {
      businessId,
      professionalIds: linkedProf?.assistedProfessionals.map((p) => p.id) ?? [],
      locationIds: linkedProf?.agendaLocationIds ?? [],
    }
  }

  return {
    businessId,
    professionalId: professionalId ?? undefined,
  }
}
