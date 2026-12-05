import 'server-only'

import { createClient } from '@/lib/db-client/server'

/*
 * Listagem de pacientes canônicos do negócio. Recebe `businessId` e escopo de profissional do
 * chamador: só para server components/actions que já derivaram o escopo da sessão.
 */

/** PostgREST/Supabase limita ~1000 linhas por request; IDs em `.in()` também precisam de chunk. */
const LIST_PAGE_SIZE = 1000
const IN_FILTER_CHUNK = 150

type SupabaseServer = Awaited<ReturnType<typeof createClient>>

type PatientListRow = {
  id: string
  canonical_name: string
  canonical_phone: string
  cpf_digits: string | null
  city: string | null
}

export type BusinessPatientListItem = PatientListRow & { alias_count: number }

function logListError(step: string, message: string): void {
  if (process.env.NODE_ENV === 'development') {
    console.error(`[getBusinessPatientsForList] ${step} failed:`, message)
  }
}

async function collectDistinctColumnIds(
  fetchPage: (
    from: number,
    to: number,
  ) => Promise<{ data: Array<Record<string, unknown>> | null; error: { message: string } | null }>,
  column: string,
): Promise<Set<string>> {
  const ids = new Set<string>()
  for (let from = 0; ; from += LIST_PAGE_SIZE) {
    const to = from + LIST_PAGE_SIZE - 1
    const { data, error } = await fetchPage(from, to)
    if (error) {
      logListError('page fetch', error.message)
      break
    }
    if (!data?.length) break
    for (const row of data) {
      const id = row[column]
      if (typeof id === 'string' && id) ids.add(id)
    }
    if (data.length < LIST_PAGE_SIZE) break
  }
  return ids
}

async function fetchBusinessPatientsByIds(
  supabase: SupabaseServer,
  businessId: string,
  allowedIds: string[],
): Promise<PatientListRow[]> {
  const patients: PatientListRow[] = []

  for (let i = 0; i < allowedIds.length; i += IN_FILTER_CHUNK) {
    const chunk = allowedIds.slice(i, i + IN_FILTER_CHUNK)
    const { data, error } = await supabase
      .from('business_patients')
      .select('id, canonical_name, canonical_phone, cpf_digits, city')
      .eq('business_id', businessId)
      .in('id', chunk)
    if (error) {
      logListError('patients chunk', error.message)
      continue
    }
    if (data?.length) patients.push(...data)
  }

  return patients
}

async function fetchAllBusinessPatients(
  supabase: SupabaseServer,
  businessId: string,
): Promise<PatientListRow[]> {
  const patients: PatientListRow[] = []
  for (let from = 0; ; from += LIST_PAGE_SIZE) {
    const to = from + LIST_PAGE_SIZE - 1
    const { data, error } = await supabase
      .from('business_patients')
      .select('id, canonical_name, canonical_phone, cpf_digits, city')
      .eq('business_id', businessId)
      .order('id', { ascending: true })
      .range(from, to)
    if (error) {
      logListError('all-patients page', error.message)
      break
    }
    if (!data?.length) break
    patients.push(...data)
    if (data.length < LIST_PAGE_SIZE) break
  }
  return patients
}

async function fetchAliasCountsByPatientIds(
  supabase: SupabaseServer,
  businessId: string,
  patientIds: string[],
): Promise<Map<string, number>> {
  const aliasCountByPatient = new Map<string, number>()
  for (const id of patientIds) aliasCountByPatient.set(id, 0)

  for (let i = 0; i < patientIds.length; i += IN_FILTER_CHUNK) {
    const chunk = patientIds.slice(i, i + IN_FILTER_CHUNK)
    const { data, error } = await supabase
      .from('patient_identity_aliases')
      .select('business_patient_id')
      .eq('business_id', businessId)
      .in('business_patient_id', chunk)
    if (error) {
      logListError('aliases chunk', error.message)
      continue
    }
    for (const row of data ?? []) {
      const pid = row.business_patient_id as string
      aliasCountByPatient.set(pid, (aliasCountByPatient.get(pid) ?? 0) + 1)
    }
  }

  return aliasCountByPatient
}

/** IDs de pacientes com agendamento ou ficha manual de algum dos profissionais. */
async function collectProfessionalPatientIds(
  supabase: SupabaseServer,
  businessId: string,
  professionalIds: string[],
): Promise<Set<string>> {
  const collectFrom = (table: 'booking_requests' | 'manual_patients') =>
    collectDistinctColumnIds(
      async (from, to) => {
        const { data, error } = await supabase
          .from(table)
          .select('business_patient_id')
          .eq('business_id', businessId)
          .in('professional_id', professionalIds)
          .not('business_patient_id', 'is', null)
          .order('business_patient_id', { ascending: true })
          .range(from, to)
        return { data, error }
      },
      'business_patient_id',
    )

  const [bookingIds, manualIds] = await Promise.all([
    collectFrom('booking_requests'),
    collectFrom('manual_patients'),
  ])
  return new Set<string>([...bookingIds, ...manualIds])
}

async function withAliasCounts(
  supabase: SupabaseServer,
  businessId: string,
  patients: PatientListRow[],
  includeAliasCounts: boolean,
): Promise<BusinessPatientListItem[]> {
  const aliasCountByPatient = includeAliasCounts
    ? await fetchAliasCountsByPatientIds(
        supabase,
        businessId,
        patients.map((p) => p.id),
      )
    : null

  return patients.map((p) => ({
    id: p.id,
    canonical_name: p.canonical_name,
    canonical_phone: p.canonical_phone,
    cpf_digits: p.cpf_digits,
    city: p.city ?? null,
    alias_count: aliasCountByPatient?.get(p.id) ?? 0,
  }))
}

export async function getBusinessPatientsForList(
  businessId: string,
  professionalScope?: string | string[] | null,
  options?: { includeAliasCounts?: boolean },
): Promise<BusinessPatientListItem[]> {
  const includeAliasCounts = options?.includeAliasCounts !== false
  const supabase = await createClient()
  const professionalIds = Array.isArray(professionalScope)
    ? professionalScope.filter(Boolean)
    : professionalScope
      ? [professionalScope]
      : []

  let patients: PatientListRow[]
  if (professionalIds.length > 0) {
    const allowedIds = await collectProfessionalPatientIds(supabase, businessId, professionalIds)
    if (allowedIds.size === 0) return []
    patients = await fetchBusinessPatientsByIds(supabase, businessId, [...allowedIds])
  } else {
    patients = await fetchAllBusinessPatients(supabase, businessId)
  }

  if (!patients.length) return []
  return withAliasCounts(supabase, businessId, patients, includeAliasCounts)
}
