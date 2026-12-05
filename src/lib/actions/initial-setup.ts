'use server'

import { createClient } from '@/lib/db-client/server'
import { getUserBusiness } from '@/lib/actions/business'
import { peekClientWhatsAppConnected } from '@/lib/actions/integrations'
import { isLocationSetupComplete, hasMinimumLocationSetupData } from '@/lib/initial-setup/location-setup'
import { type InitialSetupCounts } from '@/lib/initial-setup/steps'
import {
  computeGestaoReadyForSetup,
  todayYmdLocal,
} from '@/lib/scheduling/professional-schedule-readiness'

export type InitialSetupContext = {
  businessId: string
  businessSlug: string
  dismissedAt: string | null
  /** Primeiro profissional da equipe — atalho para gestão/temporários. */
  firstProfessionalId: string | null
  counts: InitialSetupCounts
}

function computeGestaoReady(
  professionalIds: string[],
  serviceRows: Array<{ professional_id: string }>,
  scheduleRows: Array<{ professional_id: string }>,
  overrideRows: Array<{ professional_id: string; override_date: string; is_day_block?: boolean }>,
): boolean {
  return computeGestaoReadyForSetup({
    professionalIds,
    serviceRows,
    scheduleRows,
    overrideRows,
  })
}

export async function getInitialSetupContext(): Promise<InitialSetupContext | null> {
  const business = await getUserBusiness()
  if (!business) return null

  const dismissedRaw = (business as { setup_wizard_dismissed_at?: string | null })
    .setup_wizard_dismissed_at

  const supabase = await createClient()
  const businessId = business.id

  const [locationsRes, mainLocationRes, servicesRes, professionalsRes, whatsappConnected] =
    await Promise.all([
      supabase
        .from('business_locations')
        .select('id', { count: 'exact', head: true })
        .eq('business_id', businessId),
      supabase
        .from('business_locations')
        .select(
          'id, name, phone, address_street, address_number, address_city, address_state, latitude, longitude, google_maps_url, setup_completed_at',
        )
        .eq('business_id', businessId)
        .eq('is_main', true)
        .maybeSingle(),
      supabase
        .from('business_services')
        .select('id', { count: 'exact', head: true })
        .eq('business_id', businessId)
        .eq('is_active', true),
      supabase
        .from('business_professionals')
        .select('id')
        .eq('business_id', businessId)
        .is('deleted_at', null)
        .order('sort_order', { ascending: true })
        .order('name', { ascending: true }),
      peekClientWhatsAppConnected(),
    ])

  const professionalIds = (professionalsRes.data ?? []).map((p) => p.id as string)

  let gestaoReady = false
  if (professionalIds.length > 0) {
    const todayYmd = todayYmdLocal()
    const [serviceRes, scheduleRes, overrideRes] = await Promise.all([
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
        .gte('override_date', todayYmd),
    ])
    gestaoReady = computeGestaoReady(
      professionalIds,
      (serviceRes.data ?? []) as Array<{ professional_id: string }>,
      (scheduleRes.data ?? []) as Array<{ professional_id: string }>,
      (overrideRes.data ?? []) as Array<{
        professional_id: string
        override_date: string
        is_day_block?: boolean
      }>,
    )
  }

  const avatar = String((business as { avatar_url?: string | null }).avatar_url ?? '').trim()
  const description = String((business as { description?: string | null }).description ?? '').trim()

  const mainRow = mainLocationRes.data as {
    id?: string
    name?: string | null
    phone?: string | null
    address_street?: string | null
    address_number?: string | null
    address_city?: string | null
    address_state?: string | null
    latitude?: number | null
    longitude?: number | null
    google_maps_url?: string | null
    setup_completed_at?: string | null
  } | null

  if (
    mainRow?.id &&
    !mainRow.setup_completed_at &&
    hasMinimumLocationSetupData(mainRow)
  ) {
    await supabase
      .from('business_locations')
      .update({ setup_completed_at: new Date().toISOString() })
      .eq('id', mainRow.id)
      .eq('business_id', businessId)
  }

  const counts: InitialSetupCounts = {
    locationsTotal: locationsRes.count ?? 0,
    mainLocationConfigured: isLocationSetupComplete(mainRow),
    servicesCount: servicesRes.count ?? 0,
    professionalsCount: professionalIds.length,
    gestaoReady,
    publicPageReady: Boolean(avatar && description),
    whatsappConnected,
  }

  return {
    businessId: business.id,
    businessSlug: String(business.slug ?? ''),
    dismissedAt: dismissedRaw ?? null,
    firstProfessionalId: professionalIds[0] ?? null,
    counts,
  }
}
