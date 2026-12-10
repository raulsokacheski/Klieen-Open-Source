import { createClient } from '@/lib/db-client/server'
import { attachServiceLocationIds } from '@/lib/actions/services'
import { onlyPublicBookableServices } from '@/lib/booking/public-bookable-service'
import { buildScheduleSlugRegistry, resolvePublicSchedulePrefillTokens } from '@/lib/booking/public-schedule-slug'
import {
  buildPublicScheduleShareContext,
  type PublicScheduleShareContext,
  type PublicScheduleShareProfessional,
} from '@/lib/booking/public-schedule-share'
import { parsePublicScheduleSearchParams } from '@/lib/booking/public-schedule-url'
import type { ValidatedSchedulePrefill } from '@/lib/booking/validate-schedule-prefill'
import { normalizePracticeAreas, professionalOneLineLabel } from '@/lib/professional-display'

/** Carrega contexto mínimo para metadados de compartilhamento (Open Graph / WhatsApp). */
export async function loadPublicScheduleSharePreview(
  slug: string,
  rawSearchParams: Record<string, string | string[] | undefined>,
): Promise<PublicScheduleShareContext | null> {
  const supabase = await createClient()

  const { data: business } = await supabase
    .from('businesses')
    .select('id, name, avatar_url, avatar_layout')
    .eq('slug', slug)
    .maybeSingle()

  if (!business) return null

  const [{ data: rawProfessionals }, { data: rawLocations }, { data: rawServices }] =
    await Promise.all([
      supabase
        .from('business_professionals')
        .select('id, name, avatar_url, profession, practice_areas, specialty, professional_registry')
        .eq('business_id', business.id)
        .eq('is_active', true)
        .eq('show_on_public_page', true),
      supabase
        .from('business_locations')
        .select('id, name, address_city, address_state')
        .eq('business_id', business.id)
        .eq('is_active', true),
      onlyPublicBookableServices(
        supabase
          .from('business_services')
          .select('id, name, location_id, price_cents, is_campaign_only')
          .eq('business_id', business.id),
      ),
    ])

  const services = await attachServiceLocationIds(supabase, rawServices ?? [])

  const registry = buildScheduleSlugRegistry({
    professionals: (rawProfessionals ?? []).map((p) => ({ id: p.id, name: p.name })),
    locations: (rawLocations ?? []).map((l) => ({ id: l.id, name: l.name })),
    services: services.map((s) => ({ id: s.id, name: s.name })),
  })

  const resolved = resolvePublicSchedulePrefillTokens(
    parsePublicScheduleSearchParams(rawSearchParams),
    registry,
  )

  const professionals: PublicScheduleShareProfessional[] = (rawProfessionals ?? []).map((p) => {
    const areas = normalizePracticeAreas((p as { practice_areas?: unknown }).practice_areas)
    const prof = (p as { profession?: string | null }).profession ?? null
    const registryLabel =
      typeof (p as { professional_registry?: string | null }).professional_registry === 'string'
        ? (p as { professional_registry: string }).professional_registry.trim()
        : ''
    return {
      id: p.id,
      name: p.name,
      avatar_url: p.avatar_url,
      specialty: professionalOneLineLabel(
        prof,
        areas,
        (p as { specialty?: string | null }).specialty ?? null,
        registryLabel || null,
      ),
    }
  })

  const schedulePrefill: ValidatedSchedulePrefill = {
    ...(resolved.professionalId ? { professionalId: resolved.professionalId } : {}),
    ...(resolved.locationId ? { locationId: resolved.locationId } : {}),
    ...(resolved.serviceId ? { serviceId: resolved.serviceId } : {}),
    ...(resolved.preferredDate ? { preferredDate: resolved.preferredDate } : {}),
    ...(resolved.lockPreferredDate ? { lockPreferredDate: true } : {}),
    ...(resolved.showServicePrice === false ? { showServicePrice: false } : {}),
  }

  return buildPublicScheduleShareContext({
    business: {
      name: business.name,
      avatar_url: business.avatar_url,
      avatar_layout: (business as { avatar_layout?: string | null }).avatar_layout,
    },
    schedulePrefill,
    professionals,
    locations: (rawLocations ?? []).map((l) => ({
      id: l.id,
      name: l.name,
      address_city: l.address_city,
      address_state: l.address_state,
    })),
    services: services.map((s) => ({
      id: s.id,
      name: s.name,
      price_cents: s.price_cents ?? null,
      is_campaign_only: s.is_campaign_only === true,
    })),
  })
}
