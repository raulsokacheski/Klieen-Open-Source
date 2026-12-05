'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/db-client/server'
import { requireBusinessOwnerPlanFeature } from '@/lib/plans/plan-gates'
import { encryptClinicalPayload, encryptRenderedHtml } from '@/lib/clinical-documents/crypto'
import type {
  CreateClinicalPrescriptionAddendumInput,
  SaveClinicalDocumentInput,
} from '@/lib/clinical-documents/db-types'
import {
  CLINICAL_ADDENDUM_PARENT_LOCKED_REQUIRED,
  CLINICAL_ADDENDUM_REASON_REQUIRED,
  CLINICAL_PRESCRIPTION_LOCKED_MESSAGE,
} from '@/lib/clinical-documents/clinical-record-lock'
import {
  assertClinicalWriteScope,
  assertProfessionalClinicalAction,
} from '@/lib/clinical-documents/clinical-write-auth'
import { requireUpdatedRowId } from '@/lib/actions/require-updated-row'
import type { OperationalCallerCtx } from '@/lib/dashboard/operational-booking-scope'

const BUSINESS_NOT_FOUND = 'Negócio não encontrado.'
const DOCUMENT_NOT_FOUND = 'Documento não encontrado.'

async function resolveClinicalWriteCtx() {
  const { resolveOperationalCallerCtx } = await import('@/lib/dashboard/caller-scope')
  return resolveOperationalCallerCtx()
}

/** Contexto da sessão para ações de receita: profissional (nunca secretariado) com plano ativo. */
async function resolvePrescriptionWriteCtx(
  mode: 'create' | 'update',
): Promise<{ error: string } | { ctx: OperationalCallerCtx }> {
  const ctx = await resolveClinicalWriteCtx()
  if (!ctx) return { error: BUSINESS_NOT_FOUND }
  const rxGate = assertProfessionalClinicalAction(ctx, 'receita')
  if (rxGate) return rxGate
  const gate = await requireBusinessOwnerPlanFeature(ctx.businessId, 'prontuario', mode)
  if ('error' in gate) return { error: gate.error }
  return { ctx }
}

async function loadDocumentReadCore() {
  return import('@/lib/clinical-documents/clinical-document-read')
}

export async function getClinicalDocument(documentId: string) {
  const ctx = await resolveClinicalWriteCtx()
  if (!ctx) return { error: DOCUMENT_NOT_FOUND }
  const { getClinicalDocumentInScope } = await loadDocumentReadCore()
  return getClinicalDocumentInScope(ctx, documentId)
}

export async function listClinicalDocumentsForPatient(businessPatientId: string) {
  const ctx = await resolveClinicalWriteCtx()
  if (!ctx) return { error: BUSINESS_NOT_FOUND }
  const { listClinicalDocumentsForPatientInScope } = await loadDocumentReadCore()
  return listClinicalDocumentsForPatientInScope(ctx, businessPatientId)
}

export async function listClinicalDocumentsForBooking(bookingId: string) {
  const ctx = await resolveClinicalWriteCtx()
  if (!ctx) return { error: BUSINESS_NOT_FOUND }
  const { listClinicalDocumentsForBookingInScope } = await loadDocumentReadCore()
  return listClinicalDocumentsForBookingInScope(ctx, bookingId)
}

/** Trava receita (raiz) do profissional do caller; `standaloneOnly` recusa receita de atendimento. */
async function lockPrescriptionInScope(
  documentId: string,
  opts: { standaloneOnly: boolean; actionLabel: string; failure: string },
): Promise<{ error?: string }> {
  const resolved = await resolvePrescriptionWriteCtx('update')
  if ('error' in resolved) return { error: resolved.error }
  const { ctx } = resolved

  const supabase = await createClient()
  const { data: row } = await supabase
    .from('clinical_documents')
    .select('id, document_type, booking_id, finalized_at, professional_id')
    .eq('id', documentId)
    .eq('business_id', ctx.businessId)
    .maybeSingle()

  if (!row || assertClinicalWriteScope(ctx, row.professional_id as string)) {
    return { error: DOCUMENT_NOT_FOUND }
  }
  if (row.document_type !== 'prescription') {
    return { error: `Somente receitas podem ser ${opts.actionLabel} por aqui.` }
  }
  if (opts.standaloneOnly && row.booking_id) {
    return { error: 'Receitas de atendimento são finalizadas ao encerrar a sessão.' }
  }
  if (row.finalized_at) return { error: CLINICAL_PRESCRIPTION_LOCKED_MESSAGE }

  const now = new Date().toISOString()
  const updated = await requireUpdatedRowId(
    supabase
      .from('clinical_documents')
      .update({ finalized_at: now, updated_at: now })
      .eq('id', documentId)
      .eq('business_id', ctx.businessId)
      .eq('document_type', 'prescription')
      .is('finalized_at', null),
    opts.failure,
  )
  if (updated.error) return updated
  revalidatePath('/b/dashboard')
  revalidatePath('/p/dashboard')
  return {}
}

/** Finaliza receita avulsa (sem atendimento vinculado). */
export async function finalizeClinicalPrescriptionRecord(
  documentId: string,
): Promise<{ error?: string }> {
  return lockPrescriptionInScope(documentId, {
    standaloneOnly: true,
    actionLabel: 'finalizadas',
    failure: 'Não foi possível finalizar a receita.',
  })
}

/** @deprecated Receitas de atendimento são travadas ao encerrar a sessão (finalizeSessionClinicalRecords). */
export async function confirmClinicalPrescription(
  documentId: string,
): Promise<{ error?: string }> {
  return lockPrescriptionInScope(documentId, {
    standaloneOnly: false,
    actionLabel: 'confirmadas',
    failure: 'Não foi possível confirmar a receita.',
  })
}

export async function saveClinicalDocument(
  input: SaveClinicalDocumentInput,
): Promise<{ error?: string; id?: string }> {
  const ctx = await resolveClinicalWriteCtx()
  if (!ctx) return { error: BUSINESS_NOT_FOUND }
  const { saveClinicalDocumentInScope } = await import(
    '@/lib/clinical-documents/clinical-document-write'
  )
  return saveClinicalDocumentInScope(ctx, input)
}

function normalizeAddendumReason(reason: string): string | null {
  const trimmed = reason.trim()
  if (trimmed.length < 3) return null
  return trimmed
}

/** Cria adendo de receita confirmada (original permanece intocável). */
export async function createClinicalPrescriptionAddendum(
  input: CreateClinicalPrescriptionAddendumInput,
): Promise<{ error?: string; id?: string }> {
  const reason = normalizeAddendumReason(input.reason)
  if (!reason) return { error: CLINICAL_ADDENDUM_REASON_REQUIRED }

  const resolved = await resolvePrescriptionWriteCtx('create')
  if ('error' in resolved) return { error: resolved.error }
  const { ctx } = resolved

  const { getClinicalDocumentInScope } = await loadDocumentReadCore()
  const parentResult = await getClinicalDocumentInScope(ctx, input.parentId)
  if (
    !('document' in parentResult) ||
    !parentResult.document ||
    assertClinicalWriteScope(ctx, parentResult.document.professionalId)
  ) {
    return { error: 'Receita original não encontrada.' }
  }

  const parent = parentResult.document
  if (parent.documentType !== 'prescription') {
    return { error: 'Somente receitas podem receber adendo por aqui.' }
  }
  if (!parent.finalizedAt) {
    return { error: CLINICAL_ADDENDUM_PARENT_LOCKED_REQUIRED }
  }
  if (parent.parentId) {
    return { error: 'Adendo deve referenciar a receita original, não outro adendo.' }
  }

  const { createEmptyPrescription } = await import('@/lib/clinical-documents/types/prescription')
  const { getPrescriptionCylinderAxisError } = await import(
    '@/lib/clinical-documents/validate/validate-cylinder-axis'
  )

  const rxPayload = {
    ...createEmptyPrescription(),
    ...(input.payload as object),
    addendumMeta: { reason },
  }
  const cylinderAxisError = getPrescriptionCylinderAxisError(rxPayload)
  if (cylinderAxisError) return { error: cylinderAxisError }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Sessão expirada.' }

  const now = new Date().toISOString()
  const { data, error } = await supabase
    .from('clinical_documents')
    .insert({
      business_id: ctx.businessId,
      business_patient_id: parent.businessPatientId,
      professional_id: parent.professionalId,
      booking_id: parent.bookingId,
      document_type: 'prescription',
      source_ficha_id: parent.sourceFichaId,
      parent_id: parent.id,
      payload_enc: encryptClinicalPayload(rxPayload),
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
