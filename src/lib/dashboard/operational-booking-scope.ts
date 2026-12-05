import type { PDashboardDataScope } from '@/lib/dashboard/p-dashboard-operational-scope'
import type { PDashboardScopeShape } from '@/lib/dashboard/p-dashboard-scope-rules'
import { navCountsScopeFromPDashboard } from '@/lib/dashboard/p-dashboard-scope-rules'

export type OperationalCallerCtx = {
  businessId: string
  linkedProfId: string | null
  assistedProfessionalIds: string[] | null
  allowedLocationIds: string[] | null
  isSecretariado: boolean
}

type ScopeableQuery = {
  eq: (column: string, value: string) => ScopeableQuery
  in: (column: string, values: string[]) => ScopeableQuery
}

/** UUID impossível — nega resultados quando o escopo exige filtro mas a lista está vazia. */
export const DENY_ALL_BOOKING_SCOPE_ID = '00000000-0000-4000-8000-000000000000'

export type BookingRequestsListScopeOpts = {
  professionalId?: string
  professionalIds?: string[]
  locationIds?: string[]
}

/** Filtro fail-closed para listagens/contagens de booking_requests no /p. */
export function applyBookingRequestsListScope<Q>(
  query: Q,
  opts: BookingRequestsListScopeOpts,
): Q {
  let scoped = query as unknown as ScopeableQuery

  if (opts.professionalId) {
    scoped = scoped.eq('professional_id', opts.professionalId)
  } else if (opts.professionalIds !== undefined) {
    scoped = scoped.in(
      'professional_id',
      opts.professionalIds.length > 0
        ? opts.professionalIds
        : [DENY_ALL_BOOKING_SCOPE_ID],
    )
  }

  if (opts.locationIds !== undefined) {
    scoped = scoped.in(
      'location_id',
      opts.locationIds.length > 0 ? opts.locationIds : [DENY_ALL_BOOKING_SCOPE_ID],
    )
  }

  return scoped as Q
}

type ScopeableQueryLegacy = {
  eq: (column: string, value: string) => ScopeableQueryLegacy
  in: (column: string, values: string[]) => ScopeableQueryLegacy
}

/** Contexto operacional unificado (convidado, dono, secretariado). */
export function operationalCallerFromScope(scope: PDashboardScopeShape): OperationalCallerCtx {
  const nav = navCountsScopeFromPDashboard(scope)
  return {
    businessId: scope.businessId,
    linkedProfId: scope.isSecretariado ? null : scope.professionalId,
    assistedProfessionalIds: scope.isSecretariado
      ? nav.professionalIds ?? []
      : nav.professionalIds ?? null,
    allowedLocationIds: scope.isSecretariado ? nav.locationIds ?? [] : nav.locationIds ?? null,
    isSecretariado: scope.isSecretariado,
  }
}

/** Contexto operacional com escopo efetivo (inclui dono via cookie do seletor). */
export function operationalCallerFromDataScope(
  scope: PDashboardScopeShape,
  dataScope: PDashboardDataScope,
): OperationalCallerCtx {
  // Secretariado: mutações/auth usam equipe assistida completa; listagens usam dataScope estreito.
  const assistedProfessionalIds = scope.isSecretariado
    ? scope.linkedProf?.assistedProfessionals.map((p) => p.id) ?? []
    : dataScope.professionalIds ?? null
  const allowedLocationIds = scope.isSecretariado
    ? scope.linkedProf?.agendaLocationIds ?? []
    : dataScope.locationIds ?? null

  return {
    businessId: dataScope.businessId,
    linkedProfId: scope.isSecretariado ? null : dataScope.professionalId ?? null,
    assistedProfessionalIds,
    allowedLocationIds,
    isSecretariado: scope.isSecretariado,
  }
}

/**
 * Autoriza filtros de listagem: businessId vem da sessão (roleCtx);
 * profissional/unidade do cliente só estreitam dentro do papel.
 * Vinculado → só o dele; secretariado → assistidos + unidades; dono → filtros opcionais.
 */
export function authorizeBookingListScope(
  roleCtx: OperationalCallerCtx,
  requested?: BookingRequestsListScopeOpts,
): BookingRequestsListScopeOpts {
  if (roleCtx.linkedProfId) {
    if (requested?.professionalId && requested.professionalId !== roleCtx.linkedProfId) {
      return { professionalIds: [] }
    }
    if (
      requested?.professionalIds &&
      requested.professionalIds.length > 0 &&
      !requested.professionalIds.includes(roleCtx.linkedProfId)
    ) {
      return { professionalIds: [] }
    }
    return { professionalId: roleCtx.linkedProfId }
  }

  if (roleCtx.isSecretariado) {
    const allowedProf = roleCtx.assistedProfessionalIds ?? []
    const allowedLoc = roleCtx.allowedLocationIds ?? []

    const professionalId = requested?.professionalId
    let professionalIds = requested?.professionalIds
    let locationIds = requested?.locationIds

    if (professionalId) {
      if (!allowedProf.includes(professionalId)) {
        return { professionalIds: [], locationIds: [] }
      }
      professionalIds = undefined
    } else if (professionalIds !== undefined) {
      professionalIds = professionalIds.filter((id) => allowedProf.includes(id))
    } else {
      professionalIds = allowedProf
    }

    if (locationIds !== undefined) {
      locationIds = locationIds.filter((id) => allowedLoc.includes(id))
    } else {
      locationIds = allowedLoc
    }

    return { professionalId, professionalIds, locationIds }
  }

  return {
    professionalId: requested?.professionalId,
    professionalIds: requested?.professionalIds,
    locationIds: requested?.locationIds,
  }
}

/** Aplica filtros de profissional/unidade em queries de booking_requests. */
export function scopeBookingRequestQuery<T>(query: T, ctx: OperationalCallerCtx): T {
  let scoped = query as unknown as ScopeableQueryLegacy
  if (ctx.linkedProfId) {
    scoped = scoped.eq('professional_id', ctx.linkedProfId)
  } else if (ctx.isSecretariado) {
    scoped = scoped.in(
      'professional_id',
      ctx.assistedProfessionalIds?.length
        ? ctx.assistedProfessionalIds
        : [DENY_ALL_BOOKING_SCOPE_ID],
    )
    scoped = scoped.in(
      'location_id',
      ctx.allowedLocationIds?.length
        ? ctx.allowedLocationIds
        : [DENY_ALL_BOOKING_SCOPE_ID],
    )
  }
  return scoped as T
}

/** Aplica filtros de profissional em business_schedule_blocks (sempre vinculado a um profissional). */
export function scopeScheduleBlockQuery<T>(query: T, ctx: OperationalCallerCtx): T {
  let scoped = query as unknown as ScopeableQueryLegacy
  if (ctx.linkedProfId) {
    scoped = scoped.eq('professional_id', ctx.linkedProfId)
  } else if (ctx.isSecretariado) {
    scoped = scoped.in(
      'professional_id',
      ctx.assistedProfessionalIds?.length
        ? ctx.assistedProfessionalIds
        : [DENY_ALL_BOOKING_SCOPE_ID],
    )
  }
  return scoped as T
}

export function assertOperationalProfessionalAllowed(
  ctx: OperationalCallerCtx,
  professionalId: string | null | undefined,
): { ok: true } | { ok: false; error: string } {
  const pid = professionalId?.trim()
  if (ctx.isSecretariado && !ctx.assistedProfessionalIds?.length) {
    return { ok: false, error: 'Acesso negado.' }
  }
  if (!pid) {
    if (ctx.isSecretariado) {
      return { ok: false, error: 'Selecione o profissional.' }
    }
    return { ok: true }
  }
  if (ctx.linkedProfId && pid !== ctx.linkedProfId) {
    return { ok: false, error: 'Acesso negado.' }
  }
  if (ctx.isSecretariado) {
    if (!ctx.assistedProfessionalIds?.includes(pid)) {
      return { ok: false, error: 'Acesso negado.' }
    }
  }
  return { ok: true }
}

export function assertOperationalLocationAllowed(
  ctx: OperationalCallerCtx,
  locationId: string | null | undefined,
): { ok: true } | { ok: false; error: string } {
  const lid = locationId?.trim()
  if (!lid || !ctx.isSecretariado || !ctx.allowedLocationIds?.length) return { ok: true }
  if (!ctx.allowedLocationIds.includes(lid)) {
    return { ok: false, error: 'Acesso negado a esta unidade.' }
  }
  return { ok: true }
}

export function assertOperationalBookingRowAllowed(
  ctx: OperationalCallerCtx,
  row: { professional_id?: string | null; location_id?: string | null },
): { ok: true } | { ok: false; error: string } {
  const profGate = assertOperationalProfessionalAllowed(ctx, row.professional_id)
  if (!profGate.ok) return profGate
  return assertOperationalLocationAllowed(ctx, row.location_id)
}
