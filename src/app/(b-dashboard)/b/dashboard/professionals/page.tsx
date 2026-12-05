import { Suspense } from 'react'
import { redirect } from 'next/navigation'
import { getBDashboardOwnerBusiness } from '@/lib/secretariado/b-dashboard-page'
import { getLocations } from '@/lib/actions/locations'
import { getAgendaLocationIdsByProfessionalIds } from '@/lib/actions/professional-agenda-locations'
import { getBusinessProfessionalsAddGate, getBusinessSecretariesAddGate } from '@/lib/plans/usage-summary'
import { createClient } from '@/lib/db-client/server'
import { CardGridSkeleton } from '@/components/skeletons'
import { getArchivedProfessionals } from '@/lib/actions/professionals'
import { ProfessionalsManager } from './ProfessionalsManagerLoader'
import { professionalOneLineLabel, normalizePracticeAreas } from '@/lib/professional-display'
import { normalizeLogoLayout } from '@/lib/logo-layout'
import {
  normalizeFacebookUrl,
  normalizeInstagramHandle,
  normalizeLinkedinUrl,
} from '@/lib/social-links'
import { isSecretariadoTemplate, type SecretariadoModuleOverrides, type SecretariadoTemplate } from '@/lib/secretariado/permissions'
import {
  buildProfessionalsWithActiveSchedule,
  todayYmdLocal,
} from '@/lib/scheduling/professional-schedule-readiness'

export const metadata = { title: 'Profissionais — KLIEEN' }

function ProfessionalsPageFallback() {
  return <CardGridSkeleton count={3} columns="1-2-3" />
}

async function ProfessionalsPageContent() {
  const business = await getBDashboardOwnerBusiness()
  if (!business) redirect('/home/register-business')

  const supabase = await createClient()
  const [{ data: professionals }, { data: pendingInvites }, allLocations, planGate, secretaryGate, archivedProfessionals] = await Promise.all([
    supabase
      .from('business_professionals')
      .select(
        `
        id,
        name,
        profession,
        professional_registry,
        practice_areas,
        specialty,
        avatar_url,
        public_description,
        instagram,
        facebook,
        linkedin,
        is_active,
        show_on_public_page,
        linked_user_email,
        linked_user_id,
        professional_type,
        temp_access_expires_at,
        secretariado_template,
        secretariado_module_overrides,
        booking_notifications_enabled,
        advance_reminders_enabled,
        agenda_preview_enabled,
        logo_url,
        logo_layout
      `,
      )
      .eq('business_id', business.id)
      .is('deleted_at', null)
      .order('sort_order', { ascending: true })
      .order('name', { ascending: true }),
    supabase
      .from('professional_invites')
      .select('id, professional_id, invited_email')
      .eq('business_id', business.id)
      .eq('status', 'pending'),
    getLocations(business.id),
    getBusinessProfessionalsAddGate(business.id),
    getBusinessSecretariesAddGate(business.id),
    getArchivedProfessionals(),
  ])

  const businessLocations = allLocations
    .filter((loc) => loc.is_active)
    .map((loc) => ({ id: loc.id, name: loc.name, is_main: loc.is_main }))

  const profIds = (professionals ?? []).map((p) => p.id)

  let agendaLocationIdsByProf: Record<string, string[]> = {}
  let professionalsWithSchedule = new Set<string>()
  let professionalsWithServices = new Set<string>()
  let hasActiveProntuarioSchemas = false

  if (profIds.length > 0) {
    const [locationIdsByProf, scheduleResult, overrideResult, serviceResult, schemasResult] =
      await Promise.all([
      getAgendaLocationIdsByProfessionalIds(business.id, profIds),
      supabase.from('professional_schedules').select('professional_id').in('professional_id', profIds),
      supabase
        .from('professional_schedule_overrides')
        .select('professional_id, override_date, is_day_block')
        .in('professional_id', profIds)
        .gte('override_date', todayYmdLocal()),
      supabase.from('professional_services').select('professional_id').in('professional_id', profIds),
      supabase
        .from('prontuario_schemas')
        .select('id')
        .eq('business_id', business.id)
        .eq('is_active', true)
        .is('deleted_at', null)
        .limit(1),
    ])
    agendaLocationIdsByProf = locationIdsByProf
    professionalsWithSchedule = buildProfessionalsWithActiveSchedule(
      (scheduleResult.data ?? []) as Array<{ professional_id: string }>,
      (overrideResult.data ?? []) as Array<{
        professional_id: string
        override_date: string
        is_day_block: boolean
      }>,
    )
    professionalsWithServices = new Set(
      (serviceResult.data ?? []).map((row) => row.professional_id),
    )
    hasActiveProntuarioSchemas = Boolean(schemasResult.data?.length)
  }
  const phoneByProfId = new Map<string, string | null>()
  const prescriptionPhoneByProfId = new Map<string, string | null>()
  if (profIds.length > 0) {
    const { data: privateRows } = await supabase
      .from('business_professional_private')
      .select('professional_id, phone, prescription_phone')
      .in('professional_id', profIds)
    for (const row of privateRows ?? []) {
      phoneByProfId.set(row.professional_id, row.phone ?? null)
      prescriptionPhoneByProfId.set(
        row.professional_id,
        (row as { prescription_phone?: string | null }).prescription_phone ?? null,
      )
    }
  }

  const inviteByProf = new Map(
    (pendingInvites ?? []).map((i) => [i.professional_id, { id: i.id, invited_email: i.invited_email }]),
  )

  const professionalsNormalized = (professionals ?? []).map((p) => {
    const practice_areas = normalizePracticeAreas(p.practice_areas)
    const profession = p.profession ?? null
    const professional_registry =
      typeof p.professional_registry === 'string' && p.professional_registry.trim()
        ? p.professional_registry.trim()
        : null
    return {
      id: p.id,
      name: p.name,
      profession,
      professional_registry,
      practice_areas,
      specialty: professionalOneLineLabel(
        profession,
        practice_areas,
        p.specialty,
        professional_registry,
      ),
      avatar_url: p.avatar_url,
      logo_url:
        typeof p.logo_url === 'string' && p.logo_url.trim() ? p.logo_url.trim() : null,
      logo_layout: normalizeLogoLayout(p.logo_layout),
      public_description:
        typeof p.public_description === 'string' && p.public_description.trim()
          ? p.public_description.trim()
          : null,
      instagram: normalizeInstagramHandle(p.instagram),
      facebook: normalizeFacebookUrl(p.facebook),
      linkedin: normalizeLinkedinUrl(p.linkedin),
      is_active: p.is_active,
      show_on_public_page:
        (p as { show_on_public_page?: boolean | null }).show_on_public_page !== false,
      linked_user_email: p.linked_user_email,
      linked_user_id: p.linked_user_id,
      phone: phoneByProfId.get(p.id) ?? null,
      prescription_phone: prescriptionPhoneByProfId.get(p.id) ?? null,
      booking_notifications_enabled:
        (p as { booking_notifications_enabled?: boolean | null }).booking_notifications_enabled !== false,
      advance_reminders_enabled:
        (p as { advance_reminders_enabled?: boolean | null }).advance_reminders_enabled !== false,
      agenda_preview_enabled:
        (p as { agenda_preview_enabled?: boolean | null }).agenda_preview_enabled !== false,
      pendingInvite: inviteByProf.get(p.id) ?? null,
      invite: null,
      professional_type: (p as { professional_type?: string }).professional_type ?? null,
      temp_access_expires_at: (p as { temp_access_expires_at?: string | null }).temp_access_expires_at ?? null,
      secretariado_template: isSecretariadoTemplate((p as { secretariado_template?: string }).secretariado_template)
        ? ((p as { secretariado_template: SecretariadoTemplate }).secretariado_template)
        : 'recepcao',
      secretariado_module_overrides:
        (p as { secretariado_module_overrides?: SecretariadoModuleOverrides }).secretariado_module_overrides ?? {},
      agenda_location_ids: agendaLocationIdsByProf[p.id] ?? [],
    }
  })

  return (
    <ProfessionalsManager
      professionals={professionalsNormalized}
      archivedProfessionals={archivedProfessionals}
      businessId={business.id}
      businessLocations={businessLocations}
      professionalsWithSchedule={professionalsWithSchedule}
      professionalsWithServices={professionalsWithServices}
      hasActiveProntuarioSchemas={hasActiveProntuarioSchemas}
      planGate={planGate}
      secretaryGate={secretaryGate}
    />
  )
}

export default function BProfessionalsPage() {
  return (
    <Suspense fallback={<ProfessionalsPageFallback />}>
      <ProfessionalsPageContent />
    </Suspense>
  )
}
