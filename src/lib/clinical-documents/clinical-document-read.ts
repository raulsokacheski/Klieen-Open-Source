import 'server-only'

import { createClient } from '@/lib/db-client/server'
import { requireBusinessOwnerPlanFeature } from '@/lib/plans/plan-gates'
import type { OperationalCallerCtx } from '@/lib/dashboard/operational-booking-scope'
import { decryptClinicalPayload, decryptRenderedHtml } from '@/lib/clinical-documents/crypto'
import type { ClinicalDocumentRow } from '@/lib/clinical-documents/db-types'
import { scopeClinicalProfessionalQuery } from '@/lib/clinical-documents/clinical-record-scope'
import {
  SECRETARIADO_READABLE_DOCUMENT_TYPES,
  assertClinicalReadScope,
  filterClinicalRowsInReadScope,
} from '@/lib/clinical-documents/clinical-read-scope'
import { loadClinicalBookingInScope } from '@/lib/clinical-documents/clinical-write-targets'

/*
 * Leituras de documento clínico no negócio do `ctx`, filtradas pelo papel (secretariado:
 * só declaração/recibo). Fora do escopo = "não encontrado"/lista vazia.
 * Nunca 'use server': as actions públicas ficam em actions/clinical-documents.ts.
 */

const DOCUMENT_NOT_FOUND = 'Documento não encontrado.'

function mapDocumentRow(row: ClinicalDocumentRow) {
  return {
    id: row.id,
    businessId: row.business_id,
    businessPatientId: row.business_patient_id,
    professionalId: row.professional_id,
    bookingId: row.booking_id,
    documentType: row.document_type,
    sourceFichaId: row.source_ficha_id,
    parentId: row.parent_id,
    payload: decryptClinicalPayload(row.payload_enc),
    renderedHtml: decryptRenderedHtml(row.rendered_html_enc),
    finalizedAt: row.finalized_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

export type ClinicalDocumentRecord = ReturnType<typeof mapDocumentRow>

async function prontuarioReadAllowed(ctx: OperationalCallerCtx): Promise<{ error: string } | null> {
  const gate = await requireBusinessOwnerPlanFeature(ctx.businessId, 'prontuario', 'read')
  return 'error' in gate ? { error: gate.error } : null
}

/** Restringe tipos legíveis já na query (secretariado nunca lê receita). */
function scopeDocumentTypeQuery<T>(query: T, ctx: OperationalCallerCtx): T {
  if (!ctx.isSecretariado) return query
  return (query as unknown as { in: (c: string, v: string[]) => T }).in(
    'document_type',
    SECRETARIADO_READABLE_DOCUMENT_TYPES,
  )
}

export async function getClinicalDocumentInScope(
  ctx: OperationalCallerCtx,
  documentId: string,
): Promise<{ error: string } | { document: ClinicalDocumentRecord }> {
  const gate = await prontuarioReadAllowed(ctx)
  if (gate) return gate

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('clinical_documents')
    .select('*')
    .eq('id', documentId)
    .eq('business_id', ctx.businessId)
    .maybeSingle()

  const row = data as ClinicalDocumentRow | null
  if (error || !row || !(await assertClinicalReadScope(supabase, ctx, row))) {
    return { error: DOCUMENT_NOT_FOUND }
  }
  return { document: mapDocumentRow(row) }
}

export async function listClinicalDocumentsForPatientInScope(
  ctx: OperationalCallerCtx,
  businessPatientId: string,
): Promise<{ error: string } | { documents: ClinicalDocumentRecord[] }> {
  const gate = await prontuarioReadAllowed(ctx)
  if (gate) return gate

  const supabase = await createClient()
  const query = scopeDocumentTypeQuery(
    scopeClinicalProfessionalQuery(
      supabase
        .from('clinical_documents')
        .select('*')
        .eq('business_id', ctx.businessId)
        .eq('business_patient_id', businessPatientId),
      ctx,
    ),
    ctx,
  )

  const { data, error } = await query.order('updated_at', { ascending: false })
  if (error) return { error: 'Não foi possível listar documentos.' }
  const rows = await filterClinicalRowsInReadScope(supabase, ctx, (data ?? []) as ClinicalDocumentRow[])
  return { documents: rows.map(mapDocumentRow) }
}

export async function listClinicalDocumentsForBookingInScope(
  ctx: OperationalCallerCtx,
  bookingId: string,
): Promise<{ error: string } | { documents: ClinicalDocumentRecord[] }> {
  const gate = await prontuarioReadAllowed(ctx)
  if (gate) return gate

  const supabase = await createClient()
  const booking = await loadClinicalBookingInScope(supabase, ctx, bookingId)
  if ('error' in booking) return { documents: [] }

  const query = scopeDocumentTypeQuery(
    supabase
      .from('clinical_documents')
      .select('*')
      .eq('business_id', ctx.businessId)
      .eq('booking_id', bookingId),
    ctx,
  )

  const { data, error } = await query.order('updated_at', { ascending: false })
  if (error) return { error: 'Não foi possível listar documentos do atendimento.' }
  const rows = await filterClinicalRowsInReadScope(supabase, ctx, (data ?? []) as ClinicalDocumentRow[])
  return { documents: rows.map(mapDocumentRow) }
}
