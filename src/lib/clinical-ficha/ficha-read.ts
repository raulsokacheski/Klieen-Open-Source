import 'server-only'

import { createClient } from '@/lib/db-client/server'
import { requireBusinessOwnerPlanFeature } from '@/lib/plans/plan-gates'
import type { OperationalCallerCtx } from '@/lib/dashboard/operational-booking-scope'
import { decryptClinicalPayload, decryptRenderedHtml } from '@/lib/clinical-documents/crypto'
import type { ClinicalFichaRecordRow } from '@/lib/clinical-documents/db-types'
import { scopeClinicalProfessionalQuery } from '@/lib/clinical-documents/clinical-record-scope'
import {
  assertClinicalReadScope,
  filterClinicalRowsInReadScope,
} from '@/lib/clinical-documents/clinical-read-scope'
import { loadClinicalBookingInScope } from '@/lib/clinical-documents/clinical-write-targets'

/*
 * Leituras de ficha clínica no negócio do `ctx` (contexto operacional já resolvido da sessão),
 * filtradas pelo papel. Fora do escopo = "não encontrada"/lista vazia, sem revelar existência.
 * Nunca 'use server': as actions públicas ficam em actions/clinical-ficha.ts.
 */

const FICHA_NOT_FOUND = 'Ficha não encontrada.'

const FICHA_SESSION_SELECT =
  'id, business_id, business_patient_id, professional_id, booking_id, schema_id, schema_name, specialty_context, parent_id, payload_enc, finalized_at, created_at, updated_at'

function mapFichaRowForSession(row: ClinicalFichaRecordRow) {
  return {
    id: row.id,
    businessId: row.business_id,
    businessPatientId: row.business_patient_id,
    professionalId: row.professional_id,
    bookingId: row.booking_id,
    schemaId: row.schema_id,
    schemaName: row.schema_name,
    specialtyContext: row.specialty_context,
    parentId: row.parent_id,
    payload: decryptClinicalPayload(row.payload_enc),
    finalizedAt: row.finalized_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function mapFichaRow(row: ClinicalFichaRecordRow) {
  return {
    ...mapFichaRowForSession(row),
    renderedHtml: decryptRenderedHtml(row.rendered_html_enc),
  }
}

export type ClinicalFichaSessionRecord = ReturnType<typeof mapFichaRowForSession>
export type ClinicalFichaRecord = ReturnType<typeof mapFichaRow>

async function prontuarioReadAllowed(ctx: OperationalCallerCtx): Promise<{ error: string } | null> {
  const gate = await requireBusinessOwnerPlanFeature(ctx.businessId, 'prontuario', 'read')
  return 'error' in gate ? { error: gate.error } : null
}

export async function getClinicalFichaRecordInScope(
  ctx: OperationalCallerCtx,
  fichaId: string,
): Promise<{ error: string } | { record: ClinicalFichaRecord }> {
  const gate = await prontuarioReadAllowed(ctx)
  if (gate) return gate

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('clinical_ficha_records')
    .select('*')
    .eq('id', fichaId)
    .eq('business_id', ctx.businessId)
    .maybeSingle()

  const row = data as ClinicalFichaRecordRow | null
  if (error || !row || !(await assertClinicalReadScope(supabase, ctx, row))) {
    return { error: FICHA_NOT_FOUND }
  }
  return { record: mapFichaRow(row) }
}

/** Ficha raiz de um atendimento do escopo (edição em sessão, sem HTML renderizado). */
export async function getClinicalFichaForSessionInScope(
  ctx: OperationalCallerCtx,
  bookingId: string,
  schemaId: string,
): Promise<{ error: string } | { record: ClinicalFichaSessionRecord | null }> {
  const supabase = await createClient()
  const booking = await loadClinicalBookingInScope(supabase, ctx, bookingId)
  if ('error' in booking) return { record: null }

  const { data, error } = await supabase
    .from('clinical_ficha_records')
    .select(FICHA_SESSION_SELECT)
    .eq('business_id', ctx.businessId)
    .eq('booking_id', bookingId)
    .eq('schema_id', schemaId)
    .is('parent_id', null)
    .maybeSingle()

  if (error) return { error: 'Não foi possível carregar a ficha.' }
  const row = data as ClinicalFichaRecordRow | null
  if (!row || !(await assertClinicalReadScope(supabase, ctx, row))) return { record: null }
  return { record: mapFichaRowForSession(row) }
}

/** Todas as fichas (raiz + adendos) de um atendimento do escopo. */
export async function listClinicalFichaForBookingInScope(
  ctx: OperationalCallerCtx,
  bookingId: string,
): Promise<{ error: string } | { records: ClinicalFichaRecord[] }> {
  const gate = await prontuarioReadAllowed(ctx)
  if (gate) return gate

  const supabase = await createClient()
  const booking = await loadClinicalBookingInScope(supabase, ctx, bookingId)
  if ('error' in booking) return { records: [] }

  const { data, error } = await supabase
    .from('clinical_ficha_records')
    .select('*')
    .eq('business_id', ctx.businessId)
    .eq('booking_id', bookingId)
    .order('updated_at', { ascending: true })

  if (error) return { error: 'Não foi possível listar fichas do atendimento.' }
  const rows = await filterClinicalRowsInReadScope(
    supabase,
    ctx,
    (data ?? []) as ClinicalFichaRecordRow[],
  )
  return { records: rows.map(mapFichaRow) }
}

export async function listClinicalFichaForPatientInScope(
  ctx: OperationalCallerCtx,
  businessPatientId: string,
): Promise<{ error: string } | { records: ClinicalFichaRecord[] }> {
  const gate = await prontuarioReadAllowed(ctx)
  if (gate) return gate

  const supabase = await createClient()
  const query = scopeClinicalProfessionalQuery(
    supabase
      .from('clinical_ficha_records')
      .select('*')
      .eq('business_id', ctx.businessId)
      .eq('business_patient_id', businessPatientId),
    ctx,
  )

  const { data, error } = await query.order('updated_at', { ascending: false })
  if (error) return { error: 'Não foi possível listar fichas.' }
  const rows = await filterClinicalRowsInReadScope(
    supabase,
    ctx,
    (data ?? []) as ClinicalFichaRecordRow[],
  )
  return { records: rows.map(mapFichaRow) }
}
