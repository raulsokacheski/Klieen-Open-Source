'use server'

import { createClient } from '@/lib/db-client/server'
import { createAdminClient } from '@/lib/db-client/admin'
import { getUserBusiness } from '@/lib/actions/business'
import { getAssistedProfessionalsForSecretariado, getLinkedProfessionalContext } from '@/lib/actions/professionals'
import { assertOwnerOrSecretariadoModule } from '@/lib/secretariado/access'
import { GESTAO_HREF } from '@/lib/secretariado/gestao-routes'
import { hasSecretariadoModule } from '@/lib/secretariado/permissions'
import { PROFESSIONAL_TYPE_SECRETARIADO } from '@/lib/professional-type'
import {
  buildProfessionalsWithActiveSchedule,
  todayYmdLocal,
} from '@/lib/scheduling/professional-schedule-readiness'

import type { SecretariadoModuleOverrides, SecretariadoTemplate } from '@/lib/secretariado/permissions'

export type GestaoHubSecretary = {
  id: string
  name: string
  avatar_url: string | null
  is_active: boolean
  linked_user_email: string | null
  secretariado_template: SecretariadoTemplate
  secretariado_module_overrides: SecretariadoModuleOverrides
  agenda_location_ids: string[]
}

export type GestaoSecretariadoProfile = GestaoHubSecretary & {
  temp_access_expires_at: string | null
}

export type GestaoHubProfessional = {
  id: string
  name: string
  avatar_url: string | null
  is_active: boolean
  scheduleOk: boolean
  servicesOk: boolean
}

export type GestaoPageCapabilities = {
  businessId: string
  businessSlug: string
  isSecretariado: boolean
  /** Exibir coluna / aba de prontuário na gestão. */
  canManageProntuario: boolean
  /** Aba de link de campanha — só dono. */
  canManageCampaign: boolean
  backHref: string
  hubTitle: string
  hubDescription: string
}

async function resolveBusinessSlug(businessId: string): Promise<string> {
  const owned = await getUserBusiness()
  if (owned?.id === businessId && owned.slug) return owned.slug
  const admin = createAdminClient()
  const { data } = await admin.from('businesses').select('slug').eq('id', businessId).maybeSingle()
  return data?.slug ?? ''
}

/** Dono ou secretário com b_gestao. */
export async function resolveGestaoPageCapabilities(): Promise<GestaoPageCapabilities | null> {
  const { getAccountBusinessContext } = await import('@/lib/actions/account-context')
  const accountCtx = await getAccountBusinessContext()

  if (accountCtx.ownedBusiness && !accountCtx.actingAsLinked) {
    const owned = accountCtx.ownedBusiness
    return {
      businessId: owned.id,
      businessSlug: owned.slug,
      isSecretariado: false,
      canManageProntuario: true,
      canManageCampaign: true,
      backHref: GESTAO_HREF,
      hubTitle: 'Gestão',
      hubDescription:
        'Passo 1: configure secretários (unidades e permissões). Passo 2: grades, serviços e prontuário dos profissionais.',
    }
  }

  const access = await assertOwnerOrSecretariadoModule('b_gestao')
  if ('error' in access) return null

  const permissions = access.ctx.permissions
  if (!permissions) return null

  const businessSlug = await resolveBusinessSlug(access.ctx.businessId)

  return {
    businessId: access.ctx.businessId,
    businessSlug,
    isSecretariado: true,
    canManageProntuario: hasSecretariadoModule('b_records', permissions),
    canManageCampaign: false,
    backHref: GESTAO_HREF,
    hubTitle: 'Gestão dos profissionais assistidos',
    hubDescription:
      'Configure horários, serviços e atendimentos temporários dos profissionais que você acompanha na operação.',
  }
}

export async function loadGestaoHubProfessionals(
  caps: GestaoPageCapabilities,
): Promise<{
  professionals: GestaoHubProfessional[]
  hasActiveProntuarioSchemas: boolean
}> {
  const supabase = await createClient()

  let rows: Array<{
    id: string
    name: string
    avatar_url: string | null
    is_active: boolean
  }> = []

  if (caps.isSecretariado) {
    const linked = await getLinkedProfessionalContext()
    if (!linked?.is_temp) return { professionals: [], hasActiveProntuarioSchemas: false }

    const assisted = await getAssistedProfessionalsForSecretariado(
      caps.businessId,
      linked.professionalId,
    )
    rows = assisted.map((p) => ({
      id: p.id,
      name: p.name,
      avatar_url: p.avatar_url,
      is_active: true,
    }))
  } else {
    const { data } = await supabase
      .from('business_professionals')
      .select('id, name, avatar_url, is_active, professional_type')
      .eq('business_id', caps.businessId)
      .is('deleted_at', null)
      .neq('professional_type', PROFESSIONAL_TYPE_SECRETARIADO)
      .order('sort_order', { ascending: true })
      .order('name', { ascending: true })

    rows = (data ?? []).map((p) => ({
      id: p.id,
      name: p.name,
      avatar_url: p.avatar_url ?? null,
      is_active: p.is_active !== false,
    }))
  }

  const professionalIds = rows.map((p) => p.id)

  const [serviceRows, scheduleRows, overrideRowsResult, activeSchemasResult] =
    professionalIds.length > 0
      ? await Promise.all([
          supabase
            .from('professional_services')
            .select('professional_id')
            .in('professional_id', professionalIds),
          supabase
            .from('professional_schedules')
            .select('professional_id')
            .in('professional_id', professionalIds),
          supabase
            .from('professional_schedule_overrides')
            .select('professional_id, override_date, is_day_block')
            .in('professional_id', professionalIds)
            .gte('override_date', todayYmdLocal()),
          caps.canManageProntuario
            ? supabase
                .from('prontuario_schemas')
                .select('id')
                .eq('business_id', caps.businessId)
                .eq('is_active', true)
                .is('deleted_at', null)
                .limit(1)
            : Promise.resolve({ data: [] }),
        ])
      : [{ data: [] }, { data: [] }, { data: [] }, { data: [] }]

  const professionalsWithServices = new Set(
    ((serviceRows.data ?? []) as Array<{ professional_id: string }>).map((r) => r.professional_id),
  )
  const professionalsWithActiveSchedule = buildProfessionalsWithActiveSchedule(
    (scheduleRows.data ?? []) as Array<{ professional_id: string }>,
    (overrideRowsResult.data ?? []) as Array<{
      professional_id: string
      override_date: string
      is_day_block: boolean
    }>,
  )

  const professionals: GestaoHubProfessional[] = rows.map((p) => ({
    ...p,
    scheduleOk: professionalsWithActiveSchedule.has(p.id),
    servicesOk: professionalsWithServices.has(p.id),
  }))

  const hasActiveProntuarioSchemas = Boolean(
    caps.canManageProntuario && activeSchemasResult.data && activeSchemasResult.data.length > 0,
  )

  return { professionals, hasActiveProntuarioSchemas }
}

/** Só dono: lista secretários para configurar permissões na gestão. */
export async function loadGestaoHubSecretaries(
  businessId: string,
): Promise<GestaoHubSecretary[]> {
  const owned = await getUserBusiness()
  if (!owned || owned.id !== businessId) return []

  const supabase = await createClient()
  const { data: rows } = await supabase
    .from('business_professionals')
    .select(
      'id, name, avatar_url, is_active, linked_user_email, secretariado_template, secretariado_module_overrides',
    )
    .eq('business_id', businessId)
    .eq('professional_type', PROFESSIONAL_TYPE_SECRETARIADO)
    .is('deleted_at', null)
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true })

  const ids = (rows ?? []).map((r) => r.id)
  const { getAgendaLocationIdsByProfessionalIds } = await import('@/lib/actions/professional-agenda-locations')
  const locationMap =
    ids.length > 0 ? await getAgendaLocationIdsByProfessionalIds(businessId, ids) : {}

  const { isSecretariadoTemplate } = await import('@/lib/secretariado/permissions')

  return (rows ?? []).map((row) => ({
    id: row.id,
    name: row.name,
    avatar_url: row.avatar_url ?? null,
    is_active: row.is_active !== false,
    linked_user_email: row.linked_user_email ?? null,
    secretariado_template: isSecretariadoTemplate(row.secretariado_template)
      ? row.secretariado_template
      : 'recepcao',
    secretariado_module_overrides:
      (row.secretariado_module_overrides as SecretariadoModuleOverrides) ?? {},
    agenda_location_ids: locationMap[row.id] ?? [],
  }))
}

/** Só dono: perfil completo do secretário para a tela de gestão. */
export async function loadGestaoSecretariadoProfile(
  professionalId: string,
): Promise<GestaoSecretariadoProfile | null> {
  const owned = await getUserBusiness()
  if (!owned) return null

  const supabase = await createClient()
  const { data: row } = await supabase
    .from('business_professionals')
    .select(
      'id, name, avatar_url, is_active, linked_user_email, secretariado_template, secretariado_module_overrides, temp_access_expires_at, professional_type',
    )
    .eq('id', professionalId)
    .eq('business_id', owned.id)
    .is('deleted_at', null)
    .maybeSingle()

  if (!row || row.professional_type !== PROFESSIONAL_TYPE_SECRETARIADO) return null

  const { getAgendaLocationIdsByProfessionalIds } = await import('@/lib/actions/professional-agenda-locations')
  const locationMap = await getAgendaLocationIdsByProfessionalIds(owned.id, [professionalId])
  const { isSecretariadoTemplate } = await import('@/lib/secretariado/permissions')

  return {
    id: row.id,
    name: row.name,
    avatar_url: row.avatar_url ?? null,
    is_active: row.is_active !== false,
    linked_user_email: row.linked_user_email ?? null,
    secretariado_template: isSecretariadoTemplate(row.secretariado_template)
      ? row.secretariado_template
      : 'recepcao',
    secretariado_module_overrides:
      (row.secretariado_module_overrides as SecretariadoModuleOverrides) ?? {},
    agenda_location_ids: locationMap[professionalId] ?? [],
    temp_access_expires_at: row.temp_access_expires_at ?? null,
  }
}
