import 'server-only'

import { queryAdmin } from '@/lib/db/client'
import { getTodayDateSaoPaulo } from '@/lib/date/brazil-today'
import {
  getPDashboardOperationalScope,
  type PDashboardOperationalScope,
} from '@/lib/dashboard/p-dashboard-operational-scope'
import { getCachedBusinessPlanSnapshot } from '@/lib/plans/cached-dashboard-plan'
import { snapshotHasFeature } from '@/lib/plans/dashboard-plan'
import { hasSecretariadoModule } from '@/lib/secretariado/permissions'
import {
  parseReportFilters,
  type ReportFilters,
  type ReportSearchParams,
} from '@/lib/reports/report-filters'

/**
 * Escopo de dados dos relatórios — derivado SÓ da sessão (nunca de IDs do cliente).
 * `null` = sem restrição dentro do negócio; array vazio = nega tudo (fail-closed).
 */
export type ReportScope = {
  businessId: string
  professionalIds: string[] | null
  locationIds: string[] | null
  /** Secretariado sem módulo financeiro não vê valores. */
  showRevenue: boolean
}

export type ReportOption = { id: string; name: string; inactive?: boolean }

export type ReportFilterOptions = {
  professionals: ReportOption[]
  locations: ReportOption[]
  services: ReportOption[]
}

export type ReportContext = {
  operational: PDashboardOperationalScope
  scope: ReportScope
  filters: ReportFilters
  options: ReportFilterOptions
  today: string
  canReturnReminders: boolean
  /** Mostrar quebra por profissional (visão de equipe). */
  showProfessionalBreakdown: boolean
}

export type ReportContextResult =
  | { ok: true; ctx: ReportContext }
  | { ok: false; reason: 'no_scope' | 'module_denied' | 'plan' }

function scopeFromOperational(op: PDashboardOperationalScope): ReportScope {
  const { dataScope, scope } = op
  const professionalIds = dataScope.professionalId
    ? [dataScope.professionalId]
    : dataScope.professionalIds !== undefined
      ? dataScope.professionalIds
      : null
  const locationIds = dataScope.locationIds !== undefined ? dataScope.locationIds : null

  const showRevenue =
    !scope.isSecretariado ||
    Boolean(scope.linkedProf && hasSecretariadoModule('p_financeiro', scope.linkedProf.permissions))

  return { businessId: dataScope.businessId, professionalIds, locationIds, showRevenue }
}

async function loadFilterOptions(
  op: PDashboardOperationalScope,
  scope: ReportScope,
): Promise<ReportFilterOptions> {
  const [locRows, svcRows] = await Promise.all([
    queryAdmin<{ id: string; name: string | null; is_active: boolean | null }>(
      `select id::text, name, is_active
         from business_locations
        where business_id = $1
          and ($2::uuid[] is null or id = any($2::uuid[]))
        order by is_active desc nulls last, name`,
      [scope.businessId, scope.locationIds],
    ),
    queryAdmin<{ id: string; name: string | null; is_active: boolean | null }>(
      `select id::text, name, is_active
         from business_services
        where business_id = $1
        order by is_active desc nulls last, sort_order nulls last, name`,
      [scope.businessId],
    ),
  ])

  const allowedProfs = scope.professionalIds ? new Set(scope.professionalIds) : null
  const professionals = op.isIndividualProfessionalView
    ? []
    : op.professionals
        .filter((p) => !allowedProfs || allowedProfs.has(p.id))
        .map((p) => ({ id: p.id, name: p.name }))

  return {
    professionals,
    locations: locRows.map((r) => ({
      id: r.id,
      name: r.name?.trim() || 'Unidade sem nome',
      inactive: r.is_active === false,
    })),
    services: svcRows.map((r) => ({
      id: r.id,
      name: r.name?.trim() || 'Serviço sem nome',
      inactive: r.is_active === false,
    })),
  }
}

/** Descarta IDs de filtro que não pertencem às opções do escopo (evita IDOR por query string). */
function sanitizeFilters(filters: ReportFilters, options: ReportFilterOptions): ReportFilters {
  const has = (list: ReportOption[], id: string | null) =>
    id != null && list.some((o) => o.id.toLowerCase() === id)
  return {
    ...filters,
    professionalId: has(options.professionals, filters.professionalId)
      ? filters.professionalId
      : null,
    locationId: has(options.locations, filters.locationId) ? filters.locationId : null,
    serviceId: has(options.services, filters.serviceId) ? filters.serviceId : null,
  }
}

export async function loadReportContext(sp: ReportSearchParams): Promise<ReportContextResult> {
  const operational = await getPDashboardOperationalScope()
  if (!operational) return { ok: false, reason: 'no_scope' }

  const { scope: pScope } = operational
  if (
    pScope.isSecretariado &&
    pScope.linkedProf &&
    !hasSecretariadoModule('p_reports', pScope.linkedProf.permissions)
  ) {
    return { ok: false, reason: 'module_denied' }
  }

  const planCaps = await getCachedBusinessPlanSnapshot(pScope.businessId)
  if (!planCaps.features.relatorios) return { ok: false, reason: 'plan' }

  const scope = scopeFromOperational(operational)
  const today = getTodayDateSaoPaulo()
  const options = await loadFilterOptions(operational, scope)
  const filters = sanitizeFilters(parseReportFilters(sp, today), options)

  return {
    ok: true,
    ctx: {
      operational,
      scope,
      filters,
      options,
      today,
      canReturnReminders: snapshotHasFeature(planCaps.features, 'return_reminders'),
      showProfessionalBreakdown: options.professionals.length > 1,
    },
  }
}
