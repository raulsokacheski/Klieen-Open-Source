'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/db-client/server'
import { getUserBusiness } from './business'
import { PROFESSIONAL_TYPE_SECRETARIADO } from '@/lib/professional-type'

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function uniqueValidUuids(ids: string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const raw of ids) {
    const id = raw.trim()
    if (!UUID_RE.test(id) || seen.has(id)) continue
    seen.add(id)
    out.push(id)
  }
  return out
}

/** Valida que os IDs pertencem ao negócio e estão ativos. */
export async function validateActiveBusinessLocationIds(
  businessId: string,
  locationIds: string[],
): Promise<{ error: string } | { locationIds: string[] }> {
  const normalized = uniqueValidUuids(locationIds)
  if (normalized.length === 0) {
    return { error: 'Selecione ao menos uma unidade.' }
  }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('business_locations')
    .select('id')
    .eq('business_id', businessId)
    .eq('is_active', true)
    .in('id', normalized)

  if (error) return { error: 'Não foi possível validar as unidades.' }

  const found = new Set((data ?? []).map((row) => row.id))
  if (found.size !== normalized.length) {
    return { error: 'Uma ou mais unidades são inválidas ou estão inativas.' }
  }

  return { locationIds: normalized }
}

export async function getProfessionalAgendaLocationIds(
  professionalId: string,
): Promise<string[]> {
  if (!UUID_RE.test(professionalId)) return []

  const supabase = await createClient()
  const { data } = await supabase
    .from('professional_agenda_location_access')
    .select('location_id')
    .eq('professional_id', professionalId)

  return (data ?? []).map((row) => row.location_id)
}

export async function getAgendaLocationIdsByProfessionalIds(
  businessId: string,
  professionalIds: string[],
): Promise<Record<string, string[]>> {
  const ids = professionalIds.filter((id) => UUID_RE.test(id))
  if (ids.length === 0) return {}

  const supabase = await createClient()
  const { data } = await supabase
    .from('professional_agenda_location_access')
    .select('professional_id, location_id')
    .eq('business_id', businessId)
    .in('professional_id', ids)

  const map: Record<string, string[]> = {}
  for (const row of data ?? []) {
    if (!map[row.professional_id]) map[row.professional_id] = []
    map[row.professional_id].push(row.location_id)
  }
  return map
}

/** Dono: substitui unidades da agenda de um secretariado. */
export async function setSecretariadoAgendaLocations(
  professionalId: string,
  locationIds: string[],
): Promise<{ error: string } | { success: true }> {
  const business = await getUserBusiness()
  if (!business) return { error: 'Negócio não encontrado.' }

  if (!UUID_RE.test(professionalId)) return { error: 'Profissional inválido.' }

  const supabase = await createClient()
  const { data: prof } = await supabase
    .from('business_professionals')
    .select('id, professional_type')
    .eq('id', professionalId)
    .eq('business_id', business.id)
    .maybeSingle()

  if (!prof) return { error: 'Profissional não encontrado.' }
  if (prof.professional_type !== PROFESSIONAL_TYPE_SECRETARIADO) {
    return { error: 'Esta opção é apenas para perfis de secretariado.' }
  }

  const validated = await validateActiveBusinessLocationIds(business.id, locationIds)
  if ('error' in validated) return { error: validated.error }

  const { error: delErr } = await supabase
    .from('professional_agenda_location_access')
    .delete()
    .eq('professional_id', professionalId)
    .eq('business_id', business.id)

  if (delErr) return { error: 'Não foi possível atualizar as unidades.' }

  const rows = validated.locationIds.map((locationId) => ({
    business_id: business.id,
    professional_id: professionalId,
    location_id: locationId,
  }))

  const { error: insErr } = await supabase
    .from('professional_agenda_location_access')
    .insert(rows)

  if (insErr) return { error: 'Não foi possível salvar as unidades.' }

  const { GESTAO_HREF, gestaoSecretariadoProfilePath } = await import('@/lib/secretariado/gestao-routes')
  revalidatePath('/b/dashboard/professionals')
  revalidatePath(GESTAO_HREF)
  revalidatePath(gestaoSecretariadoProfilePath(professionalId))
  revalidatePath('/p/dashboard/agenda')
  revalidatePath('/p/dashboard/requests')
  return { success: true }
}
