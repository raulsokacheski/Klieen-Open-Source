import type { SupabaseClient } from '@supabase/supabase-js'

/** Quantidade de profissionais distintos vinculados a cada `business_services.id`. */
export async function getProfessionalCountByServiceId(
  supabase: SupabaseClient,
  businessId: string
): Promise<Record<string, number>> {
  const { data: pros } = await supabase
    .from('business_professionals')
    .select('id')
    .eq('business_id', businessId)
    .is('deleted_at', null)

  const profIds = (pros ?? []).map((p: { id: string }) => p.id)
  if (profIds.length === 0) return {}

  const { data: rows } = await supabase
    .from('professional_services')
    .select('service_id, professional_id')
    .in('professional_id', profIds)

  const byService = new Map<string, Set<string>>()
  for (const row of (rows ?? []) as { service_id: string; professional_id: string }[]) {
    if (!byService.has(row.service_id)) byService.set(row.service_id, new Set())
    byService.get(row.service_id)!.add(row.professional_id)
  }

  const result: Record<string, number> = {}
  for (const [serviceId, set] of byService) {
    result[serviceId] = set.size
  }
  return result
}
