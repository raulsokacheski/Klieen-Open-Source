'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/db-client/server'
import { normalizePatientDisplayName, normalizePatientCity } from '@/lib/patients/normalize-patient-name'
import {
  buildBusinessPatientClientKey,
  normalizeCpfDigits,
  type BusinessPatientSummary,
} from '@/lib/patients/business-patient'
import { isValidCPFDigits } from '@/lib/validation/br-tax-id'
import { normalizeBrazilPhoneDigits } from '@/lib/phone/normalize-brazil-phone'
import { resolvePatientCallerCtx } from '@/lib/actions/patient-records'
import { requireUpdatedRowId } from '@/lib/actions/require-updated-row'
import { ensureBusinessPatient } from '@/lib/patients/business-patient-identity'
import { syncBusinessPatientContact } from '@/lib/patients/business-patient-contact-sync'
import { loadPatientSummary, PATIENT_NOT_FOUND } from '@/lib/patients/business-patient-summary'

export type UpdatePatientProfileInput = {
  businessPatientId?: string | null
  currentPhone: string
  currentName: string
  newName: string
  newPhone: string
  /** Vazio remove CPF; omitido não altera CPF */
  cpfRaw?: string
  /** Vazio remove cidade; omitido não altera cidade */
  city?: string
  manualPatientId?: string | null
}

export type UpdatePatientProfileResult =
  | { success: true; businessPatientId: string; clientKey: string }
  | { error: string }
  | { cpfConflict: true; existingPatient: BusinessPatientSummary }

type SupabaseServer = Awaited<ReturnType<typeof createClient>>

const CPF_SAVE_FAILED = 'Erro ao salvar CPF do paciente.'

/** UPDATE de um campo do paciente já validado; 0 linhas ou erro viram mensagem segura. */
function updatePatientField(
  supabase: SupabaseServer,
  businessId: string,
  patientId: string,
  patch: { cpf_digits: string | null } | { city: string | null },
  failMessage: string,
): Promise<{ error?: string }> {
  return requireUpdatedRowId(
    supabase
      .from('business_patients')
      .update({ ...patch, updated_at: new Date().toISOString() })
      .eq('id', patientId)
      .eq('business_id', businessId),
    PATIENT_NOT_FOUND,
    (error) => {
      console.error('[updatePatientProfile] field update failed:', error.message)
      return failMessage
    },
  )
}

/** Vazio remove o CPF; preenchido valida, checa conflito e grava. */
async function applyCpfChange(
  supabase: SupabaseServer,
  businessId: string,
  patientId: string,
  cpfRaw: string,
): Promise<{ error?: string } | { cpfConflict: true; existingPatient: BusinessPatientSummary }> {
  const cpfTrimmed = cpfRaw.trim()
  if (!cpfTrimmed) {
    return updatePatientField(supabase, businessId, patientId, { cpf_digits: null }, CPF_SAVE_FAILED)
  }

  const cpfDigits = normalizeCpfDigits(cpfTrimmed)
  if (!cpfDigits || !isValidCPFDigits(cpfDigits)) {
    return { error: 'CPF inválido.' }
  }

  const { data: cpfConflict } = await supabase
    .from('business_patients')
    .select('id')
    .eq('business_id', businessId)
    .eq('cpf_digits', cpfDigits)
    .neq('id', patientId)
    .maybeSingle()

  if (cpfConflict) {
    const existingPatient = await loadPatientSummary(supabase, businessId, cpfConflict.id)
    if (!existingPatient) return { error: 'Conflito de CPF não resolvido.' }
    return { cpfConflict: true, existingPatient }
  }

  return updatePatientField(supabase, businessId, patientId, { cpf_digits: cpfDigits }, CPF_SAVE_FAILED)
}

function revalidatePatientProfileSurfaces(): void {
  revalidatePath('/p/dashboard/patients')
  revalidatePath('/p/dashboard/paciente')
  revalidatePath('/p/dashboard/agenda')
  revalidatePath('/p/dashboard/requests')
  revalidatePath('/p/dashboard/consultas')
  revalidatePath('/p/dashboard/session')
  revalidatePath('/p/dashboard', 'layout')
}

/** Atualiza nome, telefone e opcionalmente CPF do paciente canônico. */
export async function updatePatientProfile(
  input: UpdatePatientProfileInput,
): Promise<UpdatePatientProfileResult> {
  const ctx = await resolvePatientCallerCtx()
  if (!ctx) return { error: 'Negócio não encontrado.' }

  const currentName = normalizePatientDisplayName(input.currentName)
  const currentPhone = input.currentPhone.trim()
  const newName = normalizePatientDisplayName(input.newName)
  const newPhone = normalizeBrazilPhoneDigits(input.newPhone)

  if (newName.length < 2) return { error: 'Nome deve ter ao menos 2 caracteres.' }
  if (!newPhone || newPhone.length < 12) {
    return { error: 'Telefone inválido. Informe com DDD (ou já com código 55).' }
  }

  const source = input.manualPatientId ? 'manual' : 'booking'
  let patientId = input.businessPatientId ?? null

  if (!patientId) {
    const ensured = await ensureBusinessPatient(ctx.businessId, currentPhone, currentName, source)
    if ('error' in ensured) return { error: ensured.error }
    patientId = ensured.id
  }

  const supabase = await createClient()

  const syncResult = await syncBusinessPatientContact({
    businessId: ctx.businessId,
    patientId,
    newName,
    newPhone,
    source,
    manualPatientId: input.manualPatientId,
  })
  if ('error' in syncResult) return syncResult

  if (input.cpfRaw !== undefined) {
    const cpfResult = await applyCpfChange(supabase, ctx.businessId, patientId, input.cpfRaw)
    if ('cpfConflict' in cpfResult) return cpfResult
    if (cpfResult.error) return { error: cpfResult.error }
  }

  if (input.city !== undefined) {
    const city = normalizePatientCity(input.city)
    const saved = await updatePatientField(
      supabase,
      ctx.businessId,
      patientId,
      { city: city || null },
      'Erro ao salvar cidade do paciente.',
    )
    if (saved.error) return { error: saved.error }
  }

  revalidatePatientProfileSurfaces()

  {
    const {
      data: { user },
    } = await supabase.auth.getUser()
    const { recordPatientActivityEvent } = await import('@/lib/patients/patient-activity-log')
    void recordPatientActivityEvent({
      businessId: ctx.businessId,
      businessPatientId: patientId,
      eventType: 'patient_edited',
      summary: 'Cadastro editado',
      actorKind: 'user',
      actorUserId: user?.id ?? null,
    })
  }

  return {
    success: true,
    businessPatientId: patientId,
    clientKey: buildBusinessPatientClientKey(patientId),
  }
}
