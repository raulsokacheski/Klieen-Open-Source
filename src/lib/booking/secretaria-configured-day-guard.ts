/**
 * Secretaria só agenda no dia em que a unidade destinada a ela está configurada.
 * A confirmação do formulário não libera esse caso.
 */

import { locationIdsConfiguredOnDate } from '@/lib/booking/configured-unit-day'
import { formatAttendancePlace } from '@/lib/booking/day-place-label'

export async function secretariaConfiguredDayError(input: {
  professionalId: string
  locationId: string
  isoDate: string
  locationName?: string | null
}): Promise<string | null> {
  const iso = input.isoDate.slice(0, 10)
  const { getPublicProfessionalRotationContext } = await import('@/lib/actions/professionals')
  const { createClient } = await import('@/lib/db-client/server')
  const supabase = await createClient()

  const [rotation, overridesResult, locationResult] = await Promise.all([
    getPublicProfessionalRotationContext([input.professionalId]),
    supabase
      .from('professional_schedule_overrides')
      .select('override_date, location_id, is_day_block')
      .eq('professional_id', input.professionalId)
      .eq('override_date', iso),
    supabase
      .from('business_locations')
      .select('name, address_city')
      .eq('id', input.locationId)
      .maybeSingle(),
  ])

  const entry = rotation[input.professionalId]
  const configured = locationIdsConfiguredOnDate({
    isoDate: iso,
    scheduleRows: entry?.rows ?? [],
    anchorYmd: entry?.anchorYmd ?? null,
    locationIds: [input.locationId],
    overrides: overridesResult.data ?? [],
  })
  if (configured.includes(input.locationId)) return null

  const location = locationResult.data as { name?: string | null; address_city?: string | null } | null
  const place =
    formatAttendancePlace({
      name: location?.name?.trim() || input.locationName?.trim() || '',
      city: location?.address_city,
    }) ?? 'a unidade destinada'

  return `A secretaria só pode agendar em ${place} nos dias em que essa unidade está configurada.`
}
