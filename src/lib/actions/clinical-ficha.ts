'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/db-client/server'
import { requireBusinessOwnerPlanFeature } from '@/lib/plans/plan-gates'
import { encryptClinicalPayload, encryptRenderedHtml } from '@/lib/clinical-documents/crypto'
import type {
  CreateClinicalFichaAddendumInput,
  SaveClinicalFichaInput,
} from '@/lib/clinical-documents/db-types'
import type { ProntuarioSchema } from '@/lib/actions/prontuario'
import { requireUpdatedRowId } from '@/lib/actions/require-updated-row'
import {
  CLINICAL_ADDENDUM_PARENT_LOCKED_REQUIRED,
  CLINICAL_ADDENDUM_REASON_REQUIRED,
  CLINICAL_FICHA_LOCKED_MESSAGE,
} from '@/lib/clinical-documents/clinical-record-lock'
import { assertClinicalWriteScope } from '@/lib/clinical-documents/clinical-write-auth'
import { normalizeFichaPayload } from '@/lib/clinical-ficha/ficha-payload'
import type { SaveClinicalFichaResult } from '@/lib/clinical-ficha/save-ficha-record'

const BUSINESS_NOT_FOUND = 'Negócio não encontrado.'
const FICHA_NOT_FOUND = 'Ficha não encontrada.'

async function resolveClinicalWriteCtx() {
  const { resolveOperationalCallerCtx } = await import('@/lib/dashboard/caller-scope')
  return resolveOperationalCallerCtx()
}

async function requireProntuarioWrite(
  businessId: string,
  mode: 'create' | 'update' = 'create',
): Promise<{ error: string } | null> {
  const gate = await requireBusinessOwnerPlanFeature(businessId, 'prontuario', mode)
  if ('error' in gate) return { error: gate.error }
  return null
}

async function loadFichaReadCore() {
  return import('@/lib/clinical-ficha/ficha-read')
}

/** Finaliza ficha clínica sem atendimento (botão Finalizar no prontuário). */
export async function finalizeClinicalFichaRecord(fichaId: string): Promise<{ error?: string }> {
  const ctx = await resolveClinicalWriteCtx()
  if (!ctx) return { error: BUSINESS_NOT_FOUND }

  const writeGate = await requireProntuarioWrite(ctx.businessId, 'update')
  if (writeGate) return { error: writeGate.error }

  const supabase = await createClient()
  const { data: row } = await supabase
    .from('clinical_ficha_records')
    .select('id, booking_id, finalized_at, professional_id')
    .eq('id', fichaId)
    .eq('business_id', ctx.businessId)
    .maybeSingle()

  if (!row || assertClinicalWriteScope(ctx, row.professional_id as string)) {
    return { error: FICHA_NOT_FOUND }
  }
  if (row.finalized_at) return { error: CLINICAL_FICHA_LOCKED_MESSAGE }
  if (row.booking_id) {
    return { error: 'Fichas de atendimento são finalizadas ao encerrar a sessão.' }
  }

  const now = new Date().toISOString()
  const updated = await requireUpdatedRowId(
    supabase
      .from('clinical_ficha_records')
      .update({ finalized_at: now, updated_at: now })
      .eq('id', fichaId)
      .eq('business_id', ctx.businessId)
      .is('finalized_at', null),
    'Não foi possível finalizar a ficha.',
  )
  if (updated.error) return updated
  revalidatePath('/b/dashboard')
  revalidatePath('/p/dashboard')
  return {}
}

/** Fichas clínicas ativas permitidas ao profissional (para nova ficha no paciente). */
export async function listAllowedClinicalSchemasForProfessional(
  professionalId: string,
): Promise<ProntuarioSchema[]> {
  const ctx = await resolveClinicalWriteCtx()
  if (!ctx) return []
  const { listAllowedClinicalSchemasInScope } = await import(
    '@/lib/clinical-documents/clinical-schema-access'
  )
  return listAllowedClinicalSchemasInScope(ctx, professionalId)
}

/** Ficha raiz do atendimento para edição em sessão (sem HTML renderizado). */
export async function getClinicalFichaForSession(bookingId: string, schemaId: string) {
  const ctx = await resolveClinicalWriteCtx()
  if (!ctx) return { error: BUSINESS_NOT_FOUND }
  const { getClinicalFichaForSessionInScope } = await loadFichaReadCore()
  return getClinicalFichaForSessionInScope(ctx, bookingId, schemaId)
}

/** Todas as fichas (raiz + adendos) de um atendimento. */
export async function listClinicalFichaForBooking(bookingId: string) {
  const ctx = await resolveClinicalWriteCtx()
  if (!ctx) return { error: BUSINESS_NOT_FOUND }
  const { listClinicalFichaForBookingInScope } = await loadFichaReadCore()
  return listClinicalFichaForBookingInScope(ctx, bookingId)
}

export async function getClinicalFichaRecord(fichaId: string) {
  const ctx = await resolveClinicalWriteCtx()
  if (!ctx) return { error: FICHA_NOT_FOUND }
  const { getClinicalFichaRecordInScope } = await loadFichaReadCore()
  return getClinicalFichaRecordInScope(ctx, fichaId)
}

export async function listClinicalFichaForPatient(businessPatientId: string) {
  const ctx = await resolveClinicalWriteCtx()
  if (!ctx) return { error: BUSINESS_NOT_FOUND }
  const { listClinicalFichaForPatientInScope } = await loadFichaReadCore()
  return listClinicalFichaForPatientInScope(ctx, businessPatientId)
}

export async function saveClinicalFichaRecord(
  input: SaveClinicalFichaInput,
): Promise<SaveClinicalFichaResult> {
  const ctx = await resolveClinicalWriteCtx()
  if (!ctx) return { error: BUSINESS_NOT_FOUND }
  const { saveClinicalFichaInScope } = await import('@/lib/clinical-ficha/save-ficha-record')
  return saveClinicalFichaInScope(ctx, input)
}

export async function createPrescriptionFromFicha(
  fichaId: string,
): Promise<{ error?: string; id?: string }> {
  const ctx = await resolveClinicalWriteCtx()
  if (!ctx) return { error: BUSINESS_NOT_FOUND }
  const { createPrescriptionFromFichaInScope } = await import(
    '@/lib/clinical-ficha/ficha-derived-documents'
  )
  return createPrescriptionFromFichaInScope(ctx, fichaId)
}

export async function createDeclarationFromFicha(
  fichaId: string,
): Promise<{ error?: string; id?: string }> {
  const ctx = await resolveClinicalWriteCtx()
  if (!ctx) return { error: BUSINESS_NOT_FOUND }
  const { createDeclarationFromFichaInScope } = await import(
    '@/lib/clinical-ficha/ficha-derived-documents'
  )
  return createDeclarationFromFichaInScope(ctx, fichaId)
}

function normalizeAddendumReason(reason: string): string | null {
  const trimmed = reason.trim()
  if (trimmed.length < 3) return null
  return trimmed
}

/** Cria adendo de ficha clínica (original finalizada permanece intocável). */
export async function createClinicalFichaAddendum(
  input: CreateClinicalFichaAddendumInput,
): Promise<{ error?: string; id?: string }> {
  const reason = normalizeAddendumReason(input.reason)
  if (!reason) return { error: CLINICAL_ADDENDUM_REASON_REQUIRED }

  const ctx = await resolveClinicalWriteCtx()
  if (!ctx) return { error: BUSINESS_NOT_FOUND }

  const writeGate = await requireProntuarioWrite(ctx.businessId, 'create')
  if (writeGate) return { error: writeGate.error }

  const { getClinicalFichaRecordInScope } = await loadFichaReadCore()
  const parentResult = await getClinicalFichaRecordInScope(ctx, input.parentId)
  if (
    !('record' in parentResult) ||
    !parentResult.record ||
    assertClinicalWriteScope(ctx, parentResult.record.professionalId)
  ) {
    return { error: 'Ficha original não encontrada.' }
  }

  const parent = parentResult.record
  if (!parent.finalizedAt) {
    return { error: CLINICAL_ADDENDUM_PARENT_LOCKED_REQUIRED }
  }
  if (parent.parentId) {
    return { error: 'Adendo deve referenciar a ficha original, não outro adendo.' }
  }

  let typedPayload = normalizeFichaPayload(input.payload)
  typedPayload = {
    ...typedPayload,
    addendumMeta: { reason },
  }

  const { getClinicalRecordCylinderAxisError } = await import(
    '@/lib/clinical-documents/validate/validate-cylinder-axis'
  )
  const cylinderAxisError = getClinicalRecordCylinderAxisError(typedPayload)
  if (cylinderAxisError) return { error: cylinderAxisError }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Sessão expirada.' }

  const now = new Date().toISOString()
  const schemaName = parent.schemaName?.trim() || 'Ficha clínica'

  const { data, error } = await supabase
    .from('clinical_ficha_records')
    .insert({
      business_id: ctx.businessId,
      business_patient_id: parent.businessPatientId,
      professional_id: parent.professionalId,
      booking_id: parent.bookingId,
      schema_id: parent.schemaId,
      schema_name: schemaName,
      specialty_context: parent.specialtyContext,
      parent_id: parent.id,
      payload_enc: encryptClinicalPayload(typedPayload),
      rendered_html_enc: encryptRenderedHtml(input.renderedHtml.trim()),
      finalized_at: now,
      created_by: user.id,
      created_at: now,
      updated_at: now,
    })
    .select('id')
    .single()

  if (error || !data) return { error: 'Não foi possível registrar o adendo.' }
  revalidatePath('/b/dashboard')
  revalidatePath('/p/dashboard')
  return { id: data.id as string }
}
