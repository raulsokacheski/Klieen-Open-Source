'use server'

import { createClient } from '@/lib/db-client/server'
import { normalizePatientNameForKey } from '@/lib/patients/patient-identity'
import { normalizePatientDisplayName } from '@/lib/patients/normalize-patient-name'
import { normalizePhoneDigits } from '@/lib/patients/business-patient'
import { getBusinessPatientsForList } from '@/lib/patients/business-patient-list'
import { resolveOperationalCallerCtx } from '@/lib/dashboard/caller-scope'
import type { OperationalCallerCtx } from '@/lib/dashboard/operational-booking-scope'

export type BusinessPatientSearchItem = {
  id: string
  canonical_name: string
  canonical_phone: string
  cpf_digits: string | null
  city: string | null
  booking_count: number
}

type SupabaseServer = Awaited<ReturnType<typeof createClient>>

type PatientSearchRow = Omit<BusinessPatientSearchItem, 'booking_count'>

const SEARCH_CANDIDATE_LIMIT = 40

/** Fail-closed: profissional deve estar no escopo operacional do caller. */
function isProfessionalAllowedForSearch(
  ctx: OperationalCallerCtx,
  professionalId: string,
): boolean {
  if (ctx.isSecretariado) {
    return (ctx.assistedProfessionalIds ?? []).includes(professionalId)
  }
  if (ctx.linkedProfId) {
    return ctx.linkedProfId === professionalId
  }
  // Dono / visão ampla: assistedProfessionalIds null = equipe inteira; lista = filtro ativo.
  if (ctx.assistedProfessionalIds == null) return true
  return ctx.assistedProfessionalIds.includes(professionalId)
}

function toSearchItem(p: PatientSearchRow): BusinessPatientSearchItem {
  return {
    id: p.id,
    canonical_name: p.canonical_name,
    canonical_phone: p.canonical_phone,
    cpf_digits: p.cpf_digits,
    city: p.city ?? null,
    booking_count: 0,
  }
}

/**
 * Lista pacientes do profissional para busca local (igual Meus pacientes).
 * Uma carga por profissional; o combobox filtra no browser.
 */
export async function listPatientsForProfessionalSearch(
  professionalId: string,
): Promise<BusinessPatientSearchItem[]> {
  const ctx = await resolveOperationalCallerCtx()
  if (!ctx) return []

  const id = professionalId.trim()
  if (!id) return []
  if (!isProfessionalAllowedForSearch(ctx, id)) return []

  const listed = await getBusinessPatientsForList(ctx.businessId, id, {
    includeAliasCounts: false,
  })
  return listed.map(toSearchItem)
}

/**
 * Lista pacientes do negócio (visão ampla) para unificar cadastros entre profissionais.
 */
export async function listPatientsForBusinessSearch(): Promise<BusinessPatientSearchItem[]> {
  const ctx = await resolveOperationalCallerCtx()
  if (!ctx) return []

  const listed = await getBusinessPatientsForList(ctx.businessId, null, {
    includeAliasCounts: false,
  })
  return listed.map(toSearchItem)
}

function escapeIlikePattern(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/%/g, '\\%').replace(/_/g, '\\_')
}

async function fetchPatientsByIdsForSearch(
  supabase: SupabaseServer,
  businessId: string,
  ids: string[],
): Promise<PatientSearchRow[]> {
  if (ids.length === 0) return []
  const { data, error } = await supabase
    .from('business_patients')
    .select('id, canonical_name, canonical_phone, cpf_digits, city')
    .eq('business_id', businessId)
    .in('id', ids)
  if (error || !data) return []
  return data as PatientSearchRow[]
}

/** Mantém só IDs com booking ou manual do profissional (sem varrer a base inteira). */
async function filterPatientIdsLinkedToProfessional(
  supabase: SupabaseServer,
  businessId: string,
  professionalId: string,
  patientIds: string[],
): Promise<Set<string>> {
  const allowed = new Set<string>()
  if (patientIds.length === 0) return allowed

  const [bookingRes, manualRes] = await Promise.all([
    supabase
      .from('booking_requests')
      .select('business_patient_id')
      .eq('business_id', businessId)
      .eq('professional_id', professionalId)
      .in('business_patient_id', patientIds)
      .not('business_patient_id', 'is', null),
    supabase
      .from('manual_patients')
      .select('business_patient_id')
      .eq('business_id', businessId)
      .eq('professional_id', professionalId)
      .in('business_patient_id', patientIds)
      .not('business_patient_id', 'is', null),
  ])

  for (const row of [...(bookingRes.data ?? []), ...(manualRes.data ?? [])]) {
    const id = row.business_patient_id
    if (typeof id === 'string' && id) allowed.add(id)
  }
  return allowed
}

/** Candidatos por nome canônico, alias (nome/telefone) e prefixo de CPF; cada consulta limitada. */
async function collectSearchCandidateIds(
  supabase: SupabaseServer,
  businessId: string,
  terms: { nameNeedle: string; nameKey: string; digits: string },
): Promise<string[]> {
  const { nameNeedle, nameKey, digits } = terms
  const pickIds = (column: 'id' | 'business_patient_id') =>
    ({ data }: { data: Array<Record<string, unknown>> | null }) =>
      (data ?? [])
        .map((row) => row[column])
        .filter((id): id is string => typeof id === 'string')
  const none = Promise.resolve([] as string[])

  const batches = await Promise.all([
    nameNeedle.length >= 2
      ? supabase
          .from('business_patients')
          .select('id')
          .eq('business_id', businessId)
          .ilike('canonical_name', `%${escapeIlikePattern(nameNeedle)}%`)
          .limit(SEARCH_CANDIDATE_LIMIT)
          .then(pickIds('id'))
      : none,
    nameKey.length >= 2
      ? supabase
          .from('patient_identity_aliases')
          .select('business_patient_id')
          .eq('business_id', businessId)
          .ilike('normalized_name', `%${escapeIlikePattern(nameKey)}%`)
          .limit(SEARCH_CANDIDATE_LIMIT)
          .then(pickIds('business_patient_id'))
      : none,
    digits.length >= 3
      ? supabase
          .from('patient_identity_aliases')
          .select('business_patient_id')
          .eq('business_id', businessId)
          .like('phone_digits', `%${escapeIlikePattern(digits)}%`)
          .limit(SEARCH_CANDIDATE_LIMIT)
          .then(pickIds('business_patient_id'))
      : none,
    digits.length >= 3
      ? supabase
          .from('business_patients')
          .select('id')
          .eq('business_id', businessId)
          .like('cpf_digits', `${escapeIlikePattern(digits)}%`)
          .limit(SEARCH_CANDIDATE_LIMIT)
          .then(pickIds('id'))
      : none,
  ])
  return batches.flat()
}

function rankSearchResults(
  patients: PatientSearchRow[],
  qKey: string,
  digits: string,
  limit: number,
): PatientSearchRow[] {
  return patients
    .map((p) => {
      const nameNorm = normalizePatientNameForKey(p.canonical_name)
      const phoneNorm = normalizePhoneDigits(p.canonical_phone)
      const nameMatch = Boolean(qKey) && nameNorm.includes(qKey)
      const phoneMatch = digits.length >= 3 && phoneNorm.includes(digits)
      const cpfMatch =
        digits.length >= 3 && Boolean(p.cpf_digits && p.cpf_digits.includes(digits))
      // score 1 mínimo: entrou via alias mesmo se o canônico não bater o texto
      const score =
        (nameMatch && nameNorm.startsWith(qKey) ? 3 : 0) +
        (nameMatch ? 2 : 0) +
        (phoneMatch ? 2 : 0) +
        (cpfMatch ? 2 : 0) || 1
      return { p, score }
    })
    .sort((a, b) => b.score - a.score || a.p.canonical_name.localeCompare(b.p.canonical_name))
    .slice(0, limit)
    .map(({ p }) => p)
}

/**
 * Busca pacientes do negócio ativo por nome, telefone ou CPF (profissional obrigatório).
 * Estratégia: consultas limitadas no Postgres + filtro de escopo só nos candidatos
 * (evita carregar a lista inteira como em Meus pacientes — lá o filtro é local).
 */
export async function searchBusinessPatients(
  query: string,
  options?: {
    limit?: number
    excludePatientId?: string | null
    /** ID único do profissional — obrigatório; sem ele a busca retorna []. */
    professionalScope?: string | string[] | null
  },
): Promise<BusinessPatientSearchItem[]> {
  const ctx = await resolveOperationalCallerCtx()
  if (!ctx) return []

  const professionalId = Array.isArray(options?.professionalScope)
    ? (options.professionalScope.find((id) => Boolean(id?.trim())) ?? '').trim()
    : (options?.professionalScope?.trim() ?? '')
  if (!professionalId) return []
  if (!isProfessionalAllowedForSearch(ctx, professionalId)) return []

  const q = query.trim()
  if (q.length < 2) return []

  const limit = Math.min(Math.max(options?.limit ?? 10, 1), 20)
  const excludeId = options?.excludePatientId?.trim() || null
  const digits = q.replace(/\D/g, '')
  const nameKey = normalizePatientNameForKey(q)

  const supabase = await createClient()

  const candidateIds = new Set(
    await collectSearchCandidateIds(supabase, ctx.businessId, {
      nameNeedle: normalizePatientDisplayName(q),
      nameKey,
      digits,
    }),
  )
  if (excludeId) candidateIds.delete(excludeId)
  if (candidateIds.size === 0) return []

  const linkedIds = await filterPatientIdsLinkedToProfessional(
    supabase,
    ctx.businessId,
    professionalId,
    [...candidateIds],
  )
  if (linkedIds.size === 0) return []

  const patients = await fetchPatientsByIdsForSearch(supabase, ctx.businessId, [...linkedIds])
  if (patients.length === 0) return []

  // Contagem de agendamentos omitida na busca (era N+1 e deixava lento).
  // O combobox só usa o número como detalhe secundário.
  return rankSearchResults(patients, nameKey, digits, limit).map(toSearchItem)
}
