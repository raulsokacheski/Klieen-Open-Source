'use server'

import { createClient } from '@/lib/db-client/server'
import { patientNamesMatch } from '@/lib/patients/patient-identity'
import { normalizeBrazilPhoneDigits } from '@/lib/phone/normalize-brazil-phone'
import { ensureBusinessPatient } from '@/lib/patients/business-patient-identity'
import type { EnsureProntuarioOptions } from '@/lib/prontuario/patient-context'

function resolveContactPhoneContext(
  patientPhone: string,
  options?: EnsureProntuarioOptions,
): { contactPhoneAvailable: boolean; phone: string } {
  if (options?.contactPhoneAvailable === false) {
    return { contactPhoneAvailable: false, phone: '' }
  }

  const phone = normalizeBrazilPhoneDigits(patientPhone)
  if (!phone && options?.businessPatientId) {
    return { contactPhoneAvailable: false, phone: '' }
  }

  return { contactPhoneAvailable: true, phone }
}

async function findExistingProntuario(
  supabase: Awaited<ReturnType<typeof createClient>>,
  businessId: string,
  schemaId: string,
  phone: string,
  name: string,
  businessPatientId: string | null,
): Promise<{ id: string; business_patient_id: string | null } | null> {
  if (businessPatientId) {
    const { data: byPatientId } = await supabase
      .from('patient_prontuarios')
      .select('id, business_patient_id')
      .eq('business_id', businessId)
      .eq('schema_id', schemaId)
      .eq('business_patient_id', businessPatientId)
      .maybeSingle()

    if (byPatientId) return byPatientId
  }

  const { data: rows } = await supabase
    .from('patient_prontuarios')
    .select('id, patient_name, business_patient_id')
    .eq('business_id', businessId)
    .eq('schema_id', schemaId)
    .eq('patient_phone', phone)

  const existing = (rows ?? []).find(row =>
    patientNamesMatch(String(row.patient_name ?? ''), name),
  )

  if (!existing) return null

  if (businessPatientId && !existing.business_patient_id) {
    await supabase
      .from('patient_prontuarios')
      .update({ business_patient_id: businessPatientId })
      .eq('id', existing.id)
  }

  return existing
}

export async function ensureProntuario(
  schemaId: string,
  patientPhone: string,
  patientName: string,
  options?: EnsureProntuarioOptions,
): Promise<{ id: string; error?: never } | { id?: never; error: string }> {
  const { resolveOperationalCallerCtx } = await import('@/lib/dashboard/caller-scope')
  const ctx = await resolveOperationalCallerCtx()
  if (!ctx) return { error: 'Negócio não encontrado.' }

  const name = patientName.trim()
  if (!name) return { error: 'Nome do paciente inválido.' }

  const { contactPhoneAvailable, phone } = resolveContactPhoneContext(patientPhone, options)
  const supabase = await createClient()

  const { data: schemaRow } = await supabase
    .from('prontuario_schemas')
    .select('name')
    .eq('id', schemaId)
    .eq('business_id', ctx.businessId)
    .is('deleted_at', null)
    .maybeSingle()

  if (!schemaRow) return { error: 'Ficha não encontrada ou excluída do catálogo.' }

  const schemaName = String(schemaRow.name ?? '').trim() || null

  let businessPatientId = options?.businessPatientId ?? null

  if (!businessPatientId) {
    const patientEnsured = await ensureBusinessPatient(ctx.businessId, phone, name, 'booking', {
      contactPhoneAvailable,
    })
    businessPatientId = 'error' in patientEnsured ? null : patientEnsured.id
  }

  const existing = await findExistingProntuario(
    supabase,
    ctx.businessId,
    schemaId,
    phone,
    name,
    businessPatientId,
  )
  if (existing) {
    return { id: existing.id }
  }

  const { data: created, error } = await supabase
    .from('patient_prontuarios')
    .insert({
      business_id: ctx.businessId,
      schema_id: schemaId,
      schema_name: schemaName,
      patient_phone: phone,
      patient_name: name,
      business_patient_id: businessPatientId,
    })
    .select('id')
    .single()

  if (error || !created) {
    console.error('[ensureProntuario] insert failed:', error?.code, error?.message)
    return { error: 'Erro ao criar prontuário do paciente.' }
  }
  return { id: created.id }
}
