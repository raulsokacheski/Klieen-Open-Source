import { Suspense } from 'react'
import { redirect, notFound } from 'next/navigation'
import {
  getProfessionalSchedule,
  getProfessionalServiceLinks,
  type ProfessionalSummary,
} from '@/lib/actions/professionals'
import { attachServiceLocationIds } from '@/lib/actions/services'
import { getLocations } from '@/lib/actions/locations'
import { loadProntuarioSchemasForBusiness } from '@/lib/prontuario/schema-catalog'
import { createAdminClient } from '@/lib/db-client/admin'
import { createClient } from '@/lib/db-client/server'
import { normalizePracticeAreas, professionalOneLineLabel } from '@/lib/professional-display'
import { getProfessionalScheduleOverrides } from '@/lib/actions/schedule-overrides'
import { loadCampaignLinkMatrix } from '@/lib/booking/load-campaign-link-matrix'
import { resolvePublicSiteOrigin } from '@/lib/site-url'
import { assertGestaoProfessionalAccess } from '@/lib/secretariado/gestao-access'
import { resolveGestaoPageCapabilities } from '@/lib/secretariado/gestao-page'
import { redirectLinkedSecretariadoFallback } from '@/lib/dashboard/secretariado-path-guard'
import { getLinkedProfessionalContext } from '@/lib/actions/professionals'
import { ProfessionalManageShell } from './ProfessionalManageShell'

function todayISO() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export const metadata = { title: 'Gestão do profissional — KLIEEN' }

type Props = { params: Promise<{ professionalId: string }> }

export default async function ProfessionalManagePage({ params }: Props) {
  const { professionalId } = await params

  const [caps, gate] = await Promise.all([
    resolveGestaoPageCapabilities(),
    assertGestaoProfessionalAccess(professionalId),
  ])

  if (!caps) return await redirectLinkedSecretariadoFallback()
  if ('error' in gate) {
    const linked = await getLinkedProfessionalContext()
    if (linked?.is_temp && linked.permissions) {
      return await redirectLinkedSecretariadoFallback()
    }
    notFound()
  }

  const businessId = gate.businessId

  const supabase = await createClient()
  const { data: prof } = await supabase
    .from('business_professionals')
    .select(
      'id, name, profession, practice_areas, specialty, avatar_url, linked_user_id, prontuario_schema_ids, deleted_at',
    )
    .eq('id', professionalId)
    .eq('business_id', businessId)
    .maybeSingle()

  if (!prof) notFound()
  if (prof.deleted_at) {
    redirect(`/p/dashboard/patients/archive/${encodeURIComponent(professionalId)}`)
  }

  const locations = await getLocations(businessId)
  const firstLocationId = locations[0]?.id ?? null
  const initialSchedule = await getProfessionalSchedule(
    professionalId,
    firstLocationId ?? undefined,
  )

  const catalog = caps.isSecretariado ? createAdminClient() : supabase
  const { data: rawServices } = await catalog
    .from('business_services')
    .select('id, name, duration_min, price_cents, is_active, location_id, is_campaign_only')
    .eq('business_id', businessId)
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true })

  const services = await attachServiceLocationIds(catalog, rawServices ?? [])

  const initialServiceLinks = await getProfessionalServiceLinks(professionalId)
  const schemas = caps.canManageProntuario ? await loadProntuarioSchemasForBusiness(businessId) : []
  const activeSchemas = schemas.filter((s) => s.is_active)

  const rawIds = prof.prontuario_schema_ids as string[] | null
  const initialProntuarioSchemaIds = rawIds && rawIds.length > 0 ? rawIds : []

  const overrideRes = await getProfessionalScheduleOverrides(professionalId, { from: todayISO() })
  const initialOverrideGroups = 'groups' in overrideRes ? overrideRes.groups : []

  const practice_areas = normalizePracticeAreas(prof.practice_areas)
  const profession = prof.profession ?? null
  const professionalSummary: ProfessionalSummary = {
    id: prof.id,
    name: prof.name,
    profession,
    practice_areas,
    specialty: professionalOneLineLabel(profession, practice_areas, prof.specialty ?? null),
    avatar_url: prof.avatar_url,
  }

  const scheduleOrigin = resolvePublicSiteOrigin()

  const campaignMatrix = caps.canManageCampaign
    ? await loadCampaignLinkMatrix(businessId, { professionalIds: [professionalId] })
    : null

  return (
    <Suspense fallback={null}>
      <ProfessionalManageShell
        professional={{
          id: prof.id,
          name: prof.name,
          avatar_url: prof.avatar_url,
          linked_user_id: prof.linked_user_id,
        }}
        professionalSummary={professionalSummary}
        locations={locations}
        initialLocationId={firstLocationId}
        initialSchedule={initialSchedule}
        allServices={services ?? []}
        initialServiceLinks={initialServiceLinks}
        activeSchemas={activeSchemas}
        initialProntuarioSchemaIds={initialProntuarioSchemaIds}
        initialOverrideGroups={initialOverrideGroups}
        businessSlug={caps.businessSlug}
        scheduleOrigin={scheduleOrigin}
        campaignMatrix={campaignMatrix}
        backHref={caps.backHref}
        isSecretariado={caps.isSecretariado}
        canManageProntuario={caps.canManageProntuario}
        canManageCampaign={caps.canManageCampaign}
      />
    </Suspense>
  )
}
