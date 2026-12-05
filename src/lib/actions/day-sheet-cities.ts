'use server'

import { createAdminClient } from '@/lib/db-client/admin'
import { resolveBookingListAuth } from '@/lib/dashboard/caller-scope'
import { applyBookingRequestsListScope } from '@/lib/dashboard/operational-booking-scope'

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const MAX_IDS = 200
const CHUNK = 80

function uniquePatientIds(raw: string[]): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  for (const value of raw) {
    if (typeof value !== 'string') continue
    const id = value.trim().toLowerCase()
    if (!UUID_RE.test(id) || seen.has(id)) continue
    seen.add(id)
    out.push(id)
    if (out.length >= MAX_IDS) break
  }
  return out
}

/**
 * Cidade do paciente para a folha impressa do dia.
 * Só devolve cidade de paciente que já aparece em um agendamento do escopo da sessão.
 */
export async function getDaySheetPatientCities(
  patientIds: string[],
): Promise<Record<string, string>> {
  if (!Array.isArray(patientIds) || patientIds.length === 0) return {}
  const ids = uniquePatientIds(patientIds)
  if (ids.length === 0) return {}

  const auth = await resolveBookingListAuth()
  if (!auth) return {}

  const db = createAdminClient()
  const allowed = new Set<string>()

  for (let index = 0; index < ids.length; index += CHUNK) {
    const chunk = ids.slice(index, index + CHUNK)
    const { data, error } = await applyBookingRequestsListScope(
      db
        .from('booking_requests')
        .select('business_patient_id')
        .eq('business_id', auth.businessId)
        .in('business_patient_id', chunk),
      auth.listScope,
    )
    if (error || !data) continue
    for (const row of data) {
      const id = row.business_patient_id
      if (typeof id === 'string' && id) allowed.add(id)
    }
  }

  if (allowed.size === 0) return {}

  const cities: Record<string, string> = {}
  const allowedIds = [...allowed]
  for (let index = 0; index < allowedIds.length; index += CHUNK) {
    const chunk = allowedIds.slice(index, index + CHUNK)
    const { data, error } = await db
      .from('business_patients')
      .select('id, city')
      .eq('business_id', auth.businessId)
      .in('id', chunk)
    if (error || !data) continue
    for (const row of data) {
      const city = typeof row.city === 'string' ? row.city.trim() : ''
      if (row.id && city) cities[row.id] = city
    }
  }

  return cities
}
