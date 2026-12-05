import 'server-only'

import { createClient } from '@/lib/db-client/server'
import type { BusinessPatientSummary, PatientIdentityAlias } from '@/lib/patients/business-patient'

export const PATIENT_NOT_FOUND = 'Paciente não encontrado.'

type SupabaseServer = Awaited<ReturnType<typeof createClient>>

async function countBookingsForPatient(
  supabase: SupabaseServer,
  businessId: string,
  patientId: string,
): Promise<number> {
  const { count } = await supabase
    .from('booking_requests')
    .select('id', { count: 'exact', head: true })
    .eq('business_id', businessId)
    .eq('business_patient_id', patientId)
  return count ?? 0
}

async function loadAliases(
  supabase: SupabaseServer,
  businessId: string,
  patientId: string,
): Promise<PatientIdentityAlias[]> {
  const { data } = await supabase
    .from('patient_identity_aliases')
    .select('id, phone_digits, normalized_name, display_name, source')
    .eq('business_id', businessId)
    .eq('business_patient_id', patientId)
    .order('created_at', { ascending: true })

  return (data ?? []) as PatientIdentityAlias[]
}

/** Resumo do paciente canônico (aliases + contagem de agendamentos); escopo já validado pelo chamador. */
export async function loadPatientSummary(
  supabase: SupabaseServer,
  businessId: string,
  patientId: string,
): Promise<BusinessPatientSummary | null> {
  const { data } = await supabase
    .from('business_patients')
    .select('id, canonical_name, canonical_phone, cpf_digits')
    .eq('business_id', businessId)
    .eq('id', patientId)
    .maybeSingle()

  if (!data) return null

  const aliases = await loadAliases(supabase, businessId, patientId)
  const booking_count = await countBookingsForPatient(supabase, businessId, patientId)

  return {
    id: data.id,
    canonical_name: data.canonical_name,
    canonical_phone: data.canonical_phone,
    cpf_digits: data.cpf_digits,
    aliases,
    booking_count,
  }
}
