'use server'

import { createClient } from '@/lib/db-client/server'
import { normalizePatientNameForKey } from '@/lib/patients/patient-identity'
import {
  normalizeCpfDigits,
  normalizePhoneDigits,
  type BusinessPatientSummary,
} from '@/lib/patients/business-patient'
import { isValidCPFDigits } from '@/lib/validation/br-tax-id'
import { resolvePatientCallerCtx } from '@/lib/actions/patient-records'
import { requireUpdatedRowId } from '@/lib/actions/require-updated-row'
import {
  ensureBusinessPatient,
  linkBusinessPatientIdToRecords,
} from '@/lib/patients/business-patient-identity'
import { loadPatientSummary, PATIENT_NOT_FOUND } from '@/lib/patients/business-patient-summary'

/*
 * Server actions de identidade do paciente (CPF, lookup, perfil). Todas derivam o negócio da
 * sessão via resolvePatientCallerCtx. Lógica que recebe businessId fica em src/lib/patients/.
 * Busca: business-patient-search.ts · Unificação: business-patient-merge.ts ·
 * Edição de cadastro: business-patient-profile.ts.
 */

export type CpfLookupResult =
  | { found: false }
  | {
      found: true
      patient: BusinessPatientSummary
      /** ID do paciente canônico atual do contexto, se diferente do encontrado */
      isSamePatient: boolean
    }

export type CpfSyncResult =
  | { success: true }
  | { error: string }
  | {
      conflict: true
      existingPatient: BusinessPatientSummary
    }

export async function lookupPatientByCpf(
  cpfRaw: string,
  currentPatientId?: string | null,
): Promise<CpfLookupResult> {
  const ctx = await resolvePatientCallerCtx()
  if (!ctx) return { found: false }

  const cpfDigits = normalizeCpfDigits(cpfRaw)
  if (!cpfDigits || !isValidCPFDigits(cpfDigits)) return { found: false }

  const supabase = await createClient()
  const { data } = await supabase
    .from('business_patients')
    .select('id')
    .eq('business_id', ctx.businessId)
    .eq('cpf_digits', cpfDigits)
    .maybeSingle()

  if (!data) return { found: false }

  const patient = await loadPatientSummary(supabase, ctx.businessId, data.id)
  if (!patient) return { found: false }

  return {
    found: true,
    patient,
    isSamePatient: currentPatientId ? currentPatientId === patient.id : false,
  }
}

export async function syncCpfToBusinessPatient(
  patientPhone: string,
  patientName: string,
  cpfRaw: string,
  options?: { allowConflict?: boolean },
): Promise<CpfSyncResult> {
  const ctx = await resolvePatientCallerCtx()
  if (!ctx) return { error: 'Negócio não encontrado.' }

  const cpfDigits = normalizeCpfDigits(cpfRaw)
  if (!cpfDigits) return { success: true }
  if (!isValidCPFDigits(cpfDigits)) return { error: 'CPF inválido.' }

  const ensured = await ensureBusinessPatient(
    ctx.businessId,
    patientPhone,
    patientName,
    'booking',
  )
  if ('error' in ensured) return { error: ensured.error }

  const supabase = await createClient()

  const { data: conflict } = await supabase
    .from('business_patients')
    .select('id')
    .eq('business_id', ctx.businessId)
    .eq('cpf_digits', cpfDigits)
    .neq('id', ensured.id)
    .maybeSingle()

  if (conflict) {
    const existingPatient = await loadPatientSummary(supabase, ctx.businessId, conflict.id)
    if (!existingPatient) return { error: 'Conflito de CPF não resolvido.' }
    if (!options?.allowConflict) {
      return { conflict: true, existingPatient }
    }
  }

  // A RPC de identidade pode devolver um paciente que a RLS esconde do caller: 0 linhas = negado.
  const saved = await requireUpdatedRowId(
    supabase
      .from('business_patients')
      .update({ cpf_digits: cpfDigits, updated_at: new Date().toISOString() })
      .eq('id', ensured.id)
      .eq('business_id', ctx.businessId),
    PATIENT_NOT_FOUND,
    (error) => {
      console.error('[syncCpfToBusinessPatient] cpf update failed:', error.message)
      return 'Erro ao salvar CPF do paciente.'
    },
  )
  if (saved.error) return { error: saved.error }

  const linked = await linkBusinessPatientIdToRecords(
    ctx.businessId,
    ensured.id,
    patientPhone,
    patientName,
  )
  if (linked.error) return { error: linked.error }

  return { success: true }
}

export async function getBusinessPatientIdForIdentity(
  patientPhone: string,
  patientName: string,
): Promise<string | null> {
  const ctx = await resolvePatientCallerCtx()
  if (!ctx) return null

  const phoneDigits = normalizePhoneDigits(patientPhone)
  const normalizedName = normalizePatientNameForKey(patientName)
  if (!phoneDigits || !normalizedName) return null

  const supabase = await createClient()
  const { data } = await supabase
    .from('patient_identity_aliases')
    .select('business_patient_id')
    .eq('business_id', ctx.businessId)
    .eq('phone_digits', phoneDigits)
    .eq('normalized_name', normalizedName)
    .maybeSingle()

  return data?.business_patient_id ?? null
}

export async function resolveIdentityFromBusinessPatientId(
  businessPatientId: string,
): Promise<{ phone: string; name: string } | null> {
  const ctx = await resolvePatientCallerCtx()
  if (!ctx) return null

  const supabase = await createClient()
  const { data } = await supabase
    .from('business_patients')
    .select('canonical_name, canonical_phone')
    .eq('id', businessPatientId)
    .eq('business_id', ctx.businessId)
    .maybeSingle()

  if (!data) return null
  return { phone: data.canonical_phone, name: data.canonical_name }
}

export async function getBusinessPatientProfile(
  businessPatientId: string,
): Promise<BusinessPatientSummary | null> {
  const ctx = await resolvePatientCallerCtx()
  if (!ctx) return null

  const supabase = await createClient()
  return loadPatientSummary(supabase, ctx.businessId, businessPatientId)
}
