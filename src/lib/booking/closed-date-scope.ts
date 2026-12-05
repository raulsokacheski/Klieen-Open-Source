/**
 * Dia fechado na agenda: pode ser global ao negócio/unidade ou só de um profissional.
 */

import type { SupabaseClient } from '@supabase/supabase-js'

function isUuid(value: string | undefined): boolean {
  return typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
}

/**
 * Linha aplicável quando:
 * - há fechamento global (`professional_id` nulo) para esse escopo; ou
 * - há fechamento do profissional indicado quando `professionalIdForMatch` está definido.
 * Se `professionalIdForMatch` for omitido/null, apenas fechamentos globais contam.
 */
export async function fetchApplicableClosedDateRow(
  supabase: SupabaseClient,
  params: {
    businessId: string
    date: string
    locationId?: string | null
    professionalIdForMatch?: string | null
  },
): Promise<{ id: string } | null> {
  const { businessId, date, locationId, professionalIdForMatch } = params

  const queryForLocation = async (loc: string | null) => {
    let q = supabase
      .from('business_closed_dates')
      .select('id')
      .eq('business_id', businessId)
      .eq('date', date)

    if (loc) q = q.eq('location_id', loc)
    else q = q.is('location_id', null)

    if (professionalIdForMatch && isUuid(professionalIdForMatch)) {
      q = q.or(`professional_id.is.null,professional_id.eq.${professionalIdForMatch}`)
    } else {
      q = q.is('professional_id', null)
    }

    const { data, error } = await q.limit(1)
    if (error || !data?.length) return null
    return { id: String((data[0] as { id: string }).id) }
  }

  if (locationId && isUuid(locationId)) {
    const specific = await queryForLocation(locationId)
    if (specific) return specific
  }

  return queryForLocation(null)
}
