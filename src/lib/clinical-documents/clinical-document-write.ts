import 'server-only'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/db-client/server'
import { requireBusinessOwnerPlanFeature } from '@/lib/plans/plan-gates'
import { requireUpdatedRowId } from '@/lib/actions/require-updated-row'
import type { OperationalCallerCtx } from '@/lib/dashboard/operational-booking-scope'
import { encryptClinicalPayload, encryptRenderedHtml } from '@/lib/clinical-documents/crypto'
import type { SaveClinicalDocumentInput } from '@/lib/clinical-documents/db-types'
import type { PrescriptionPayload } from '@/lib/clinical-documents/types/prescription'
import { isClinicalDocumentType } from '@/lib/clinical-documents/types/specialty-context'
import { CLINICAL_PRESCRIPTION_LOCKED_MESSAGE } from '@/lib/clinical-documents/clinical-record-lock'
import {
  assertClinicalWriteScope,
  assertProfessionalClinicalAction,
} from '@/lib/clinical-documents/clinical-write-auth'
import {
  assertBusinessPatientInBusiness,
  assertClinicalProfessionalInBusiness,
  loadClinicalBookingInScope,
} from '@/lib/clinical-documents/clinical-write-targets'

/*
 * Grava documento clínico no negócio do `ctx` (contexto operacional já resolvido da sessão).
 * Profissional, paciente, atendimento e ficha de origem vindos do input são conferidos aqui.
 * Nunca 'use server': a action pública é `saveClinicalDocument` (actions/clinical-documents.ts).
 */

const DOCUMENT_NOT_FOUND = 'Documento não encontrado.'

type SessionClient = Awaited<ReturnType<typeof createClient>>

type ExistingDocument = {
  id: string
  document_type: string
  professional_id: string
  finalized_at: string | null
}

async function buildPrescriptionPayload(
  ctx: OperationalCallerCtx,
  input: SaveClinicalDocumentInput,
  professionalId: string,
): Promise<{ error: string } | { payload: Record<string, unknown> }> {
  const { canUseClinicalPrescriptionInScope } = await import(
    '@/lib/clinical-documents/clinical-schema-access'
  )
  if (!(await canUseClinicalPrescriptionInScope(ctx, professionalId))) {
    return {
      error:
        'Receita indisponível: ative uma ficha clínica em Fichas e libere-a para este profissional.',
    }
  }

  const { createEmptyPrescription, normalizePrescriptionPayload } = await import(
    '@/lib/clinical-documents/types/prescription'
  )
  const { getPrescriptionCylinderAxisError } = await import(
    '@/lib/clinical-documents/validate/validate-cylinder-axis'
  )

  let rxPayload = normalizePrescriptionPayload({
    ...createEmptyPrescription(),
    ...(input.payload as object),
  })

  if (input.sourceFichaId) {
    const applied = await applySourceFichaRx(ctx, input.sourceFichaId, rxPayload)
    if ('error' in applied) return applied
    rxPayload = applied.payload
  }

  const cylinderAxisError = getPrescriptionCylinderAxisError(rxPayload)
  if (cylinderAxisError && input.finalized) return { error: cylinderAxisError }
  return { payload: rxPayload as unknown as Record<string, unknown> }
}

async function applySourceFichaRx(
  ctx: OperationalCallerCtx,
  sourceFichaId: string,
  rxPayload: PrescriptionPayload,
): Promise<{ error: string } | { payload: PrescriptionPayload }> {
  const { getClinicalFichaRecordInScope } = await import('@/lib/clinical-ficha/ficha-read')
  const { clinicalRecordHasPrescribedRx } = await import(
    '@/lib/clinical-documents/clinical-record-has-prescribed-rx'
  )
  const { applyFichaRxOntoPrescription } = await import(
    '@/lib/clinical-documents/mappers/ficha-to-prescription'
  )
  const { normalizeFichaPayload } = await import('@/lib/clinical-ficha/ficha-payload')

  const fichaResult = await getClinicalFichaRecordInScope(ctx, sourceFichaId)
  if ('error' in fichaResult) return { error: 'Ficha vinculada não encontrada.' }
  const fichaScope = assertClinicalWriteScope(ctx, fichaResult.record.professionalId)
  if (fichaScope) return { error: 'Ficha vinculada não encontrada.' }

  const missingRx =
    'Preencha a RX final na ficha antes de salvar a receita vinculada. Para emitir sem ficha, use a receita avulsa.'
  const fichaPayload = normalizeFichaPayload(fichaResult.record.payload as Record<string, unknown>)
  if (!clinicalRecordHasPrescribedRx(fichaPayload)) return { error: missingRx }

  const applied = applyFichaRxOntoPrescription(rxPayload, fichaPayload)
  if (!applied) return { error: missingRx }
  return { payload: applied }
}

async function loadExistingDocument(
  supabase: SessionClient,
  ctx: OperationalCallerCtx,
  input: SaveClinicalDocumentInput,
): Promise<{ error: string } | { existing: ExistingDocument }> {
  const { data } = await supabase
    .from('clinical_documents')
    .select('id, document_type, professional_id, finalized_at')
    .eq('id', input.id!)
    .eq('business_id', ctx.businessId)
    .maybeSingle()

  const existing = data as ExistingDocument | null
  if (!existing || existing.document_type !== input.documentType) {
    return { error: DOCUMENT_NOT_FOUND }
  }
  if (assertClinicalWriteScope(ctx, existing.professional_id)) return { error: DOCUMENT_NOT_FOUND }
  if (existing.document_type === 'prescription' && existing.finalized_at) {
    return { error: CLINICAL_PRESCRIPTION_LOCKED_MESSAGE }
  }
  return { existing }
}

/** Gates de escopo para documento novo: profissional, paciente e atendimento do negócio. */
async function assertNewDocumentTargets(
  supabase: SessionClient,
  ctx: OperationalCallerCtx,
  input: SaveClinicalDocumentInput,
): Promise<{ error: string } | null> {
  const professionalGate = await assertClinicalProfessionalInBusiness(ctx, input.professionalId)
  if (professionalGate) return professionalGate

  const patientGate = await assertBusinessPatientInBusiness(ctx.businessId, input.businessPatientId)
  if (patientGate) return patientGate

  if (input.bookingId) {
    const bookingResult = await loadClinicalBookingInScope(supabase, ctx, input.bookingId)
    if ('error' in bookingResult) return bookingResult
  }
  return null
}

function revalidateClinicalSurfaces() {
  revalidatePath('/b/dashboard')
  revalidatePath('/p/dashboard')
}

export async function saveClinicalDocumentInScope(
  ctx: OperationalCallerCtx,
  input: SaveClinicalDocumentInput,
): Promise<{ error?: string; id?: string }> {
  if (!isClinicalDocumentType(input.documentType)) {
    return { error: 'Tipo de documento inválido.' }
  }

  const gate = await requireBusinessOwnerPlanFeature(
    ctx.businessId,
    'prontuario',
    input.id ? 'update' : 'create',
  )
  if ('error' in gate) return { error: gate.error }

  const scopeGate = assertClinicalWriteScope(ctx, input.professionalId)
  if (scopeGate) return scopeGate
  if (input.documentType === 'prescription') {
    const rxGate = assertProfessionalClinicalAction(ctx, 'receita')
    if (rxGate) return rxGate
  }

  const supabase = await createClient()
  const existingResult = input.id ? await loadExistingDocument(supabase, ctx, input) : null
  if (existingResult && 'error' in existingResult) return existingResult
  if (!existingResult) {
    const targetsGate = await assertNewDocumentTargets(supabase, ctx, input)
    if (targetsGate) return targetsGate
  }

  let payloadToSave: Record<string, unknown> = input.payload
  if (input.documentType === 'prescription') {
    const professionalId = existingResult?.existing.professional_id ?? input.professionalId
    const rx = await buildPrescriptionPayload(ctx, input, professionalId)
    if ('error' in rx) return rx
    payloadToSave = rx.payload
  }

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Sessão expirada.' }

  const now = new Date().toISOString()
  const contentFields = {
    payload_enc: encryptClinicalPayload(payloadToSave),
    rendered_html_enc: encryptRenderedHtml(input.renderedHtml?.trim() ?? ''),
    updated_at: now,
  }

  if (existingResult) {
    const updated = await requireUpdatedRowId(
      supabase
        .from('clinical_documents')
        .update(contentFields)
        .eq('id', existingResult.existing.id)
        .eq('business_id', ctx.businessId),
      'Não foi possível salvar o documento.',
    )
    if (updated.error) return updated
    revalidateClinicalSurfaces()
    return { id: existingResult.existing.id }
  }

  const { data, error } = await supabase
    .from('clinical_documents')
    .insert({
      ...contentFields,
      business_id: ctx.businessId,
      business_patient_id: input.businessPatientId,
      professional_id: input.professionalId,
      booking_id: input.bookingId ?? null,
      document_type: input.documentType,
      source_ficha_id: input.sourceFichaId ?? null,
      finalized_at: input.finalized && input.documentType === 'prescription' ? now : null,
      created_by: user.id,
      created_at: now,
    })
    .select('id')
    .single()

  if (error || !data) return { error: 'Não foi possível criar o documento.' }
  revalidateClinicalSurfaces()
  return { id: data.id as string }
}
