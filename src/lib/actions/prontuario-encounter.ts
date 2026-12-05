'use server'

import { createClient } from '@/lib/db-client/server'
import { patientNamesMatch } from '@/lib/patients/patient-identity'
import {
  decryptModuleData,
  encryptModuleData,
} from '@/lib/actions/prontuario-crypto'
import { ensureBusinessPatient } from '@/lib/patients/business-patient-identity'

/** Finaliza snapshots de formulários e dados pessoais ao encerrar atendimento. */
export async function finalizeEncounterSnapshots(bookingId: string): Promise<void> {
  const { resolveOperationalCallerCtx } = await import('@/lib/dashboard/caller-scope')
  const ctx = await resolveOperationalCallerCtx()
  if (!ctx) return

  const supabase = await createClient()

  const { data: booking } = await supabase
    .from('booking_requests')
    .select('id, patient_phone, patient_name, business_patient_id, contact_phone_available, session_started_at')
    .eq('id', bookingId)
    .eq('business_id', ctx.businessId)
    .maybeSingle()

  if (!booking?.patient_name) return

  let matched: { id: string; schema_id: string; patient_name: string }[] = []

  if (booking.business_patient_id) {
    const { data: byPatientId } = await supabase
      .from('patient_prontuarios')
      .select('id, schema_id, patient_name')
      .eq('business_id', ctx.businessId)
      .eq('business_patient_id', booking.business_patient_id)
    matched = byPatientId ?? []
  }

  if (!matched.length && booking.patient_phone) {
    const { data: prontuarios } = await supabase
      .from('patient_prontuarios')
      .select('id, schema_id, patient_name')
      .eq('business_id', ctx.businessId)
      .eq('patient_phone', booking.patient_phone)

    matched = (prontuarios ?? []).filter(p =>
      patientNamesMatch(String(p.patient_name ?? ''), booking.patient_name),
    )
  }

  if (!matched.length) return

  const { data: { user } } = await supabase.auth.getUser()
  const now = new Date().toISOString()

  for (const prontuario of matched) {
    await supabase
      .from('prontuario_file_entries')
      .update({ booking_id: bookingId })
      .eq('prontuario_id', prontuario.id)
      .is('booking_id', null)

    const { data: modules } = await supabase
      .from('prontuario_schema_modules')
      .select('id, module_type')
      .eq('schema_id', prontuario.schema_id)

    const moduleTypes = new Map(
      (modules ?? []).map(m => [m.id, m.module_type as string]),
    )

    const { data: drafts } = await supabase
      .from('prontuario_encounter_snapshots')
      .select('id, module_id, data')
      .eq('prontuario_id', prontuario.id)
      .eq('booking_id', bookingId)
      .is('finalized_at', null)

    for (const draft of drafts ?? []) {
      await supabase
        .from('prontuario_encounter_snapshots')
        .update({ finalized_at: now, updated_at: now })
        .eq('id', draft.id)
    }

    const { data: moduleRows } = await supabase
      .from('prontuario_module_data')
      .select('module_id, data')
      .eq('prontuario_id', prontuario.id)

    for (const row of moduleRows ?? []) {
      const modType = moduleTypes.get(row.module_id)
      if (modType !== 'personal_info' && modType !== 'custom_form') continue

      const { data: existingSnap } = await supabase
        .from('prontuario_encounter_snapshots')
        .select('id')
        .eq('prontuario_id', prontuario.id)
        .eq('module_id', row.module_id)
        .eq('booking_id', bookingId)
        .maybeSingle()

      if (existingSnap) {
        await supabase
          .from('prontuario_encounter_snapshots')
          .update({
            data: row.data,
            finalized_at: now,
            updated_at: now,
          })
          .eq('id', existingSnap.id)
      } else {
        await supabase.from('prontuario_encounter_snapshots').insert({
          prontuario_id: prontuario.id,
          module_id: row.module_id,
          booking_id: bookingId,
          data: row.data,
          finalized_at: now,
          created_by: user?.id ?? null,
        })
      }
    }
  }
}

export async function saveEncounterFormData(
  schemaId: string,
  moduleId: string,
  patientPhone: string,
  patientName: string,
  bookingId: string,
  data: Record<string, unknown>,
  patientContext?: import('@/lib/prontuario/patient-context').EnsureProntuarioOptions,
): Promise<{ error?: string }> {
  const { resolveOperationalCallerCtx } = await import('@/lib/dashboard/caller-scope')
  const ctx = await resolveOperationalCallerCtx()
  if (!ctx) return { error: 'Negócio não encontrado.' }

  const { requireBusinessOwnerPlanFeature } = await import('@/lib/plans/plan-gates')
  const gate = await requireBusinessOwnerPlanFeature(ctx.businessId, 'prontuario', 'create')
  if ('error' in gate) return { error: gate.error }

  const supabase = await createClient()

  const { data: booking } = await supabase
    .from('booking_requests')
    .select('id, session_ended_at, contact_phone_available, business_patient_id')
    .eq('id', bookingId)
    .eq('business_id', ctx.businessId)
    .maybeSingle()

  if (!booking) return { error: 'Atendimento não encontrado.' }
  if (booking.session_ended_at) {
    return { error: 'Este atendimento já foi encerrado. O formulário não pode ser alterado.' }
  }

  const { ensureProntuario } = await import('@/lib/actions/prontuario-ensure')
  const result = await ensureProntuario(schemaId, patientPhone, patientName, {
    businessPatientId: patientContext?.businessPatientId ?? booking.business_patient_id,
    contactPhoneAvailable:
      patientContext?.contactPhoneAvailable ?? booking.contact_phone_available !== false,
  })
  if (result.error) return { error: result.error }

  const { data: { user } } = await supabase.auth.getUser()

  const { data: existing } = await supabase
    .from('prontuario_encounter_snapshots')
    .select('id, finalized_at')
    .eq('prontuario_id', result.id)
    .eq('module_id', moduleId)
    .eq('booking_id', bookingId)
    .maybeSingle()

  if (existing?.finalized_at) {
    return { error: 'Este registro já foi finalizado e não pode ser editado.' }
  }

  const payload = {
    prontuario_id: result.id,
    module_id: moduleId,
    booking_id: bookingId,
    data: encryptModuleData(data),
    created_by: user?.id ?? null,
    updated_at: new Date().toISOString(),
  }

  if (existing) {
    const { error } = await supabase
      .from('prontuario_encounter_snapshots')
      .update(payload)
      .eq('id', existing.id)
    if (error) return { error: 'Erro ao salvar formulário do atendimento.' }
  } else {
    const { error } = await supabase
      .from('prontuario_encounter_snapshots')
      .insert(payload)
    if (error) return { error: 'Erro ao salvar formulário do atendimento.' }
  }

  await ensureBusinessPatient(ctx.businessId, patientPhone, patientName, 'booking')

  return {}
}

export async function getEncounterFormData(
  prontuarioId: string,
  moduleId: string,
  bookingId: string,
): Promise<Record<string, unknown>> {
  const supabase = await createClient()
  const { data } = await supabase
    .from('prontuario_encounter_snapshots')
    .select('data, finalized_at')
    .eq('prontuario_id', prontuarioId)
    .eq('module_id', moduleId)
    .eq('booking_id', bookingId)
    .maybeSingle()

  if (!data) return {}
  return decryptModuleData(data.data as Record<string, unknown>)
}
