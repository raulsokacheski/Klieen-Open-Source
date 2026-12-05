'use server'

import { createClient } from '@/lib/db-client/server'
import { resolveOperationalCallerCtx } from '@/lib/dashboard/caller-scope'
import { normalizeBrazilPhoneDigits } from '@/lib/phone/normalize-brazil-phone'
import { patientNamesMatch, normalizePatientNameForKey } from '@/lib/patients/patient-identity'
import { normalizePatientDisplayName, normalizePatientCity } from '@/lib/patients/normalize-patient-name'
import { verifyPatientAccess } from '@/lib/patients/verify-patient-access'

type PatientCallerCtx = { businessId: string; linkedProfId: string | null }

export async function resolvePatientCallerCtx(): Promise<PatientCallerCtx | null> {
  const ctx = await resolveOperationalCallerCtx()
  if (!ctx || ctx.isSecretariado) return null
  return ctx
}

export type PatientNote = {
  id: string
  content: string
  created_at: string
}

export type PatientFile = {
  id: string
  file_name: string
  file_path: string
  file_size: number | null
  mime_type: string | null
  created_at: string
}

export type PatientRecords = {
  notes: PatientNote[]
  files: PatientFile[]
}

export type ManualPatient = {
  id: string
  patient_name: string
  patient_phone: string
  business_patient_id: string | null
  professional_id?: string | null
  created_at: string
}

function normalizePhone(phone: string): string {
  return normalizeBrazilPhoneDigits(phone)
}

function filterRowsByPatientName<T extends { patient_name?: string | null }>(
  rows: T[],
  patientName: string,
): T[] {
  return rows.filter(row => patientNamesMatch(String(row.patient_name ?? ''), patientName))
}

// ── Read ────────────────────────────────────────────────────────────────────────

export async function getPatientRecords(
  patientPhone: string,
  patientName: string,
): Promise<PatientRecords> {
  const supabase = await createClient()
  const ctx = await resolvePatientCallerCtx()
  if (!ctx) return { notes: [], files: [] }

  const name = patientName.trim()
  if (!name) return { notes: [], files: [] }

  if (
    ctx.linkedProfId &&
    !(await verifyPatientAccess(ctx.businessId, ctx.linkedProfId, patientPhone, name))
  ) {
    return { notes: [], files: [] }
  }

  const phone = normalizePhone(patientPhone)

  const [notesResult, filesResult] = await Promise.all([
    supabase
      .from('patient_notes')
      .select('id, content, created_at, patient_name')
      .eq('business_id', ctx.businessId)
      .eq('patient_phone', phone)
      .order('created_at', { ascending: false }),
    supabase
      .from('patient_files')
      .select('id, file_name, file_path, file_size, mime_type, created_at, patient_name')
      .eq('business_id', ctx.businessId)
      .eq('patient_phone', phone)
      .order('created_at', { ascending: false }),
  ])

  return {
    notes: filterRowsByPatientName(notesResult.data ?? [], name).map(
      ({ patient_name: _n, ...note }) => note as PatientNote,
    ),
    files: filterRowsByPatientName(filesResult.data ?? [], name).map(
      ({ patient_name: _n, ...file }) => file as PatientFile,
    ),
  }
}

// ── Notes ───────────────────────────────────────────────────────────────────────

export async function addPatientNote(
  patientPhone: string,
  patientName: string,
  content: string,
): Promise<{ error?: string; note?: PatientNote }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado.' }

  const ctx = await resolvePatientCallerCtx()
  if (!ctx) return { error: 'Negócio não encontrado.' }

  const name = patientName.trim()
  if (!name) return { error: 'Nome do paciente inválido.' }

  if (
    ctx.linkedProfId &&
    !(await verifyPatientAccess(ctx.businessId, ctx.linkedProfId, patientPhone, name))
  ) {
    return { error: 'Acesso negado a este paciente.' }
  }

  const trimmed = content.trim()
  if (!trimmed) return { error: 'A anotação não pode estar vazia.' }
  if (trimmed.length > 2000) return { error: 'Anotação muito longa (máximo 2000 caracteres).' }

  const { data, error } = await supabase
    .from('patient_notes')
    .insert({
      business_id: ctx.businessId,
      patient_phone: normalizePhone(patientPhone),
      patient_name: name,
      content: trimmed,
      created_by: user.id,
    })
    .select('id, content, created_at')
    .single()

  if (error) return { error: 'Erro ao salvar anotação.' }
  return { note: data as PatientNote }
}

export async function deletePatientNote(noteId: string): Promise<{ error?: string }> {
  const supabase = await createClient()
  const ctx = await resolvePatientCallerCtx()
  if (!ctx) return { error: 'Negócio não encontrado.' }

  const { error } = await supabase
    .from('patient_notes')
    .delete()
    .eq('id', noteId)
    .eq('business_id', ctx.businessId)

  if (error) return { error: 'Erro ao excluir anotação.' }
  return {}
}

// ── Files ───────────────────────────────────────────────────────────────────────

export async function savePatientFile(
  patientPhone: string,
  patientName: string,
  filePath: string,
  fileName: string,
  fileSize: number,
  mimeType: string,
): Promise<{ error?: string; file?: PatientFile }> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado.' }

  const ctx = await resolvePatientCallerCtx()
  if (!ctx) return { error: 'Negócio não encontrado.' }

  const name = patientName.trim()
  if (!name) return { error: 'Nome do paciente inválido.' }

  if (
    ctx.linkedProfId &&
    !(await verifyPatientAccess(ctx.businessId, ctx.linkedProfId, patientPhone, name))
  ) {
    return { error: 'Acesso negado a este paciente.' }
  }

  if (!filePath.startsWith(`${ctx.businessId}/`)) {
    return { error: 'Caminho de arquivo inválido.' }
  }

  const { data, error } = await supabase
    .from('patient_files')
    .insert({
      business_id: ctx.businessId,
      patient_phone: normalizePhone(patientPhone),
      patient_name: name,
      file_name: fileName,
      file_path: filePath,
      file_size: fileSize,
      mime_type: mimeType,
      uploaded_by: user.id,
    })
    .select('id, file_name, file_path, file_size, mime_type, created_at')
    .single()

  if (error) return { error: 'Erro ao registrar arquivo.' }
  return { file: data as PatientFile }
}

export async function deletePatientFile(
  fileId: string,
  filePath: string,
): Promise<{ error?: string }> {
  const supabase = await createClient()
  const ctx = await resolvePatientCallerCtx()
  if (!ctx) return { error: 'Negócio não encontrado.' }

  const { error: dbError } = await supabase
    .from('patient_files')
    .delete()
    .eq('id', fileId)
    .eq('business_id', ctx.businessId)

  if (dbError) return { error: 'Erro ao excluir arquivo.' }

  const { error: storageError } = await supabase.storage
    .from('patient-records')
    .remove([filePath])

  if (storageError) {
    console.error('patient-records storage remove error:', storageError.message)
  }

  return {}
}

export async function getSignedFileUrl(
  filePath: string,
): Promise<{ url?: string; error?: string }> {
  const supabase = await createClient()
  const ctx = await resolvePatientCallerCtx()
  if (!ctx) return { error: 'Negócio não encontrado.' }

  if (!filePath.startsWith(`${ctx.businessId}/`)) {
    return { error: 'Acesso negado.' }
  }

  const { data, error } = await supabase.storage
    .from('patient-records')
    .createSignedUrl(filePath, 3600)

  if (error || !data) return { error: 'Erro ao gerar URL de acesso.' }
  return { url: data.signedUrl }
}

// ── Manual patients ─────────────────────────────────────────────────────────────

export async function getManualPatients(): Promise<ManualPatient[]> {
  const supabase = await createClient()
  const ctx = await resolvePatientCallerCtx()
  if (!ctx) return []

  let query = supabase
    .from('manual_patients')
    .select('id, patient_name, patient_phone, business_patient_id, created_at, professional_id')
    .eq('business_id', ctx.businessId)
    .order('created_at', { ascending: false })

  if (ctx.linkedProfId) {
    query = query.or(
      `professional_id.eq.${ctx.linkedProfId},professional_id.is.null`,
    )
  }

  const { data } = await query
  return (data ?? []) as ManualPatient[]
}

export async function addManualPatient(
  patientName: string,
  patientPhone: string,
  cpfRaw?: string,
  options?: { contactPhoneAvailable?: boolean; city?: string },
): Promise<
  | { error: string }
  | { cpfConflict: true; existingPatient: import('@/lib/patients/business-patient').BusinessPatientSummary }
  | { patient: ManualPatient }
> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado.' }

  const ctx = await resolvePatientCallerCtx()
  if (!ctx) return { error: 'Negócio não encontrado.' }

  const name = normalizePatientDisplayName(patientName)
  const contactPhoneAvailable = options?.contactPhoneAvailable !== false
  const phone = contactPhoneAvailable ? normalizeBrazilPhoneDigits(patientPhone) : ''
  const cpfTrimmed = cpfRaw?.trim() ?? ''
  const city = normalizePatientCity(options?.city)

  if (name.length < 2) return { error: 'Nome deve ter ao menos 2 caracteres.' }
  if (contactPhoneAvailable && (!phone || phone.length < 12)) {
    return { error: 'Telefone inválido. Informe com DDD (ou já com código 55).' }
  }

  const { lookupPatientByCpf, syncCpfToBusinessPatient } = await import('@/lib/actions/business-patient')
  const { ensureBusinessPatient } = await import('@/lib/patients/business-patient-identity')

  if (cpfTrimmed) {
    const cpfLookup = await lookupPatientByCpf(cpfTrimmed)
    if (cpfLookup.found) {
      return { cpfConflict: true, existingPatient: cpfLookup.patient }
    }
  }

  const insertRow: {
    business_id: string
    patient_name: string
    patient_phone: string
    professional_id?: string
  } = { business_id: ctx.businessId, patient_name: name, patient_phone: phone || '' }
  if (ctx.linkedProfId) {
    insertRow.professional_id = ctx.linkedProfId
  }

  const { data, error } = await supabase
    .from('manual_patients')
    .insert(insertRow)
    .select('id, patient_name, patient_phone, business_patient_id, created_at')
    .single()

  if (error) {
    if (error.code === '23505') return { error: 'Este paciente já está cadastrado (mesmo nome e telefone).' }
    return { error: 'Erro ao cadastrar paciente.' }
  }

  const ensured = await ensureBusinessPatient(ctx.businessId, phone, name, 'manual', {
    contactPhoneAvailable,
  })
  if (!('error' in ensured)) {
    await supabase
      .from('manual_patients')
      .update({ business_patient_id: ensured.id })
      .eq('id', data.id)

    if (city) {
      await supabase
        .from('business_patients')
        .update({ city, updated_at: new Date().toISOString() })
        .eq('id', ensured.id)
        .eq('business_id', ctx.businessId)
    }

    if (ensured.created) {
      const { recordPatientActivityEvent, summaryPatientRegistered } = await import(
        '@/lib/patients/patient-activity-log'
      )
      void recordPatientActivityEvent({
        businessId: ctx.businessId,
        businessPatientId: ensured.id,
        eventType: 'patient_registered',
        summary: summaryPatientRegistered('manual'),
        actorKind: 'user',
        actorUserId: user.id,
        metadata: { register_source: 'manual' },
      })
    }
  }

  if (cpfTrimmed) {
    const cpfResult = await syncCpfToBusinessPatient(phone, name, cpfTrimmed)
    if ('error' in cpfResult) return { error: cpfResult.error }
    if ('conflict' in cpfResult) {
      return { cpfConflict: true, existingPatient: cpfResult.existingPatient }
    }
  }

  return {
    patient: {
      ...(data as ManualPatient),
      business_patient_id: 'error' in ensured ? null : ensured.id,
    },
  }
}

export async function deleteManualPatient(id: string): Promise<{ error?: string }> {
  const supabase = await createClient()
  const ctx = await resolvePatientCallerCtx()
  if (!ctx) return { error: 'Negócio não encontrado.' }

  if (ctx.linkedProfId) {
    const { data: row } = await supabase
      .from('manual_patients')
      .select('patient_phone, patient_name')
      .eq('id', id)
      .eq('business_id', ctx.businessId)
      .maybeSingle()
    if (
      !row ||
      !(await verifyPatientAccess(
        ctx.businessId,
        ctx.linkedProfId,
        row.patient_phone,
        row.patient_name,
      ))
    ) {
      return { error: 'Acesso negado a este paciente.' }
    }
  }

  const { error } = await supabase
    .from('manual_patients')
    .delete()
    .eq('id', id)
    .eq('business_id', ctx.businessId)

  if (error) return { error: 'Erro ao remover paciente.' }
  return {}
}
