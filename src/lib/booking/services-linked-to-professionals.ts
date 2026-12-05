import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * IDs de `business_services` que possuem pelo menos um vínculo em `professional_services`
 * com algum `business_professionals` ativo e visível na página pública do negócio.
 */
export async function getBusinessServiceIdsLinkedToProfessionals(
  supabase: SupabaseClient,
  businessId: string
): Promise<Set<string>> {
  const { data: pros } = await supabase
    .from('business_professionals')
    .select('id')
    .eq('business_id', businessId)
    .eq('is_active', true)
    .eq('show_on_public_page', true)

  const profIds = (pros ?? []).map((p: { id: string }) => p.id)
  if (profIds.length === 0) return new Set()

  const { data: rows } = await supabase
    .from('professional_services')
    .select('service_id')
    .in('professional_id', profIds)

  return new Set((rows ?? []).map((r: { service_id: string }) => r.service_id))
}
