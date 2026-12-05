import 'server-only'

import { createClient } from '@/lib/db-client/server'
import { patientNamesMatch, normalizePatientNameForKey } from '@/lib/patients/patient-identity'
import { normalizePatientDisplayName } from '@/lib/patients/normalize-patient-name'
import { normalizePhoneDigits, type PatientAliasSource } from '@/lib/patients/business-patient'
import { normalizeBrazilPhoneDigits } from '@/lib/phone/normalize-brazil-phone'
import { PATIENT_NOT_FOUND } from '@/lib/patients/business-patient-summary'
import { requireUpdatedRowId } from '@/lib/actions/require-updated-row'

export type SyncBusinessPatientContactInput = {
  /** Deve vir do escopo da sessão (ctx.businessId), nunca do cliente. */
  businessId: string
  patientId: string
  newName: string
  newPhone: string
  source: PatientAliasSource
  manualPatientId?: string | null
}

export type SyncBusinessPatientContactResult = { success: true } | { error: string }

type SupabaseServer = Awaited<ReturnType<typeof createClient>>

function logPropagationError(step: string, error: { message?: string } | null): void {
  if (error) console.error(`[syncBusinessPatientContact] ${step} failed:`, error.message)
}

async function hasAliasConflict(
  supabase: SupabaseServer,
  input: SyncBusinessPatientContactInput,
  phoneDigits: string,
  normalizedName: string,
): Promise<boolean> {
  const { data: aliasConflict } = await supabase
    .from('patient_identity_aliases')
    .select('business_patient_id')
    .eq('business_id', input.businessId)
    .eq('phone_digits', phoneDigits)
    .eq('normalized_name', normalizedName)
    .maybeSingle()
  return Boolean(aliasConflict && aliasConflict.business_patient_id !== input.patientId)
}

/** Propaga nome/telefone para alias, fichas manuais, agendamentos e prontuários (best-effort, com log). */
async function propagateContactToRecords(
  supabase: SupabaseServer,
  input: SyncBusinessPatientContactInput,
  previous: { canonical_name: string; canonical_phone: string },
  contact: { name: string; phone: string; phoneDigits: string; normalizedName: string },
): Promise<void> {
  const { name: newName, phone: newPhone } = contact

  const { error: aliasErr } = await supabase.from('patient_identity_aliases').upsert(
    {
      business_id: input.businessId,
      business_patient_id: input.patientId,
      phone_digits: contact.phoneDigits,
      normalized_name: contact.normalizedName,
      display_name: newName,
      source: input.source,
    },
    { onConflict: 'business_id,phone_digits,normalized_name' },
  )
  logPropagationError('alias upsert', aliasErr)

  const manualQuery = supabase
    .from('manual_patients')
    .update({ patient_name: newName, patient_phone: newPhone })
    .eq('business_id', input.businessId)
  const { error: manualErr } = input.manualPatientId
    ? await manualQuery.eq('id', input.manualPatientId)
    : await manualQuery.eq('business_patient_id', input.patientId)
  logPropagationError('manual_patients update', manualErr)

  const { error: bookingsErr } = await supabase
    .from('booking_requests')
    .update({ patient_name: newName, patient_phone: newPhone })
    .eq('business_patient_id', input.patientId)
    .eq('business_id', input.businessId)
  logPropagationError('booking_requests update', bookingsErr)

  // Agendamentos ainda sem vínculo canônico, mas com o mesmo nome+telefone antigos.
  const { error: unlinkedErr } = await supabase
    .from('booking_requests')
    .update({
      patient_name: newName,
      patient_phone: newPhone,
      business_patient_id: input.patientId,
    })
    .eq('business_id', input.businessId)
    .is('business_patient_id', null)
    .eq('patient_name', previous.canonical_name)
    .eq('patient_phone', previous.canonical_phone)
  logPropagationError('unlinked booking_requests update', unlinkedErr)

  const { error: prontuariosErr } = await supabase
    .from('patient_prontuarios')
    .update({ patient_name: newName, patient_phone: newPhone })
    .eq('business_patient_id', input.patientId)
    .eq('business_id', input.businessId)
  logPropagationError('patient_prontuarios update', prontuariosErr)
}

/**
 * Atualiza nome/telefone canônicos e propaga para registros vinculados.
 * `input.businessId` precisa ter sido derivado da sessão pelo chamador; a RLS continua valendo.
 */
export async function syncBusinessPatientContact(
  input: SyncBusinessPatientContactInput,
): Promise<SyncBusinessPatientContactResult> {
  const newName = normalizePatientDisplayName(input.newName)
  const newPhone = normalizeBrazilPhoneDigits(input.newPhone)
  const supabase = await createClient()

  const { data: existing } = await supabase
    .from('business_patients')
    .select('id, canonical_name, canonical_phone, cpf_digits')
    .eq('id', input.patientId)
    .eq('business_id', input.businessId)
    .maybeSingle()

  if (!existing) return { error: PATIENT_NOT_FOUND }

  if (input.manualPatientId) {
    const { data: manual } = await supabase
      .from('manual_patients')
      .select('id')
      .eq('id', input.manualPatientId)
      .eq('business_id', input.businessId)
      .maybeSingle()
    if (!manual) return { error: PATIENT_NOT_FOUND }
  }

  const newPhoneDigits = normalizePhoneDigits(newPhone)
  const newNormalizedName = normalizePatientNameForKey(newName)
  if (!newPhoneDigits || !newNormalizedName) {
    return { error: 'Telefone e nome são obrigatórios.' }
  }

  const identityChanged =
    !patientNamesMatch(existing.canonical_name, newName) ||
    normalizePhoneDigits(existing.canonical_phone) !== newPhoneDigits

  if (identityChanged && (await hasAliasConflict(supabase, input, newPhoneDigits, newNormalizedName))) {
    return { error: 'Já existe outro paciente com este telefone e nome.' }
  }

  const updated = await requireUpdatedRowId(
    supabase
      .from('business_patients')
      .update({
        canonical_name: newName,
        canonical_phone: newPhone,
        updated_at: new Date().toISOString(),
      })
      .eq('id', input.patientId)
      .eq('business_id', input.businessId),
    PATIENT_NOT_FOUND,
    (error) => {
      console.error('[syncBusinessPatientContact] patient update failed:', error.message)
      return 'Erro ao atualizar cadastro do paciente.'
    },
  )
  if (updated.error) return { error: updated.error }

  await propagateContactToRecords(supabase, input, existing, {
    name: newName,
    phone: newPhone,
    phoneDigits: newPhoneDigits,
    normalizedName: newNormalizedName,
  })

  return { success: true }
}
