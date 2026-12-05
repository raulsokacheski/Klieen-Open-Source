import 'server-only'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/db-client/server'
import { requireBusinessOwnerPlanFeature } from '@/lib/plans/plan-gates'
import { requireUpdatedRowId } from '@/lib/actions/require-updated-row'
import type { ProntuarioSchema } from '@/lib/actions/prontuario'
import { getClinicalSchemaForBusiness } from '@/lib/clinical-documents/clinical-schema-access'
import type { OperationalCallerCtx } from '@/lib/dashboard/operational-booking-scope'
import { encryptClinicalPayload, encryptRenderedHtml } from '@/lib/clinical-documents/crypto'
import type { SaveClinicalFichaInput } from '@/lib/clinical-documents/db-types'
import {
  CLINICAL_FICHA_LOCKED_MESSAGE,
  CLINICAL_FICHA_SESSION_ENDED_MESSAGE,
} from '@/lib/clinical-documents/clinical-record-lock'
import { assertClinicalWriteScope } from '@/lib/clinical-documents/clinical-write-auth'
import {
  assertClinicalProfessionalInBusiness,
  loadClinicalBookingInScope,
} from '@/lib/clinical-documents/clinical-write-targets'
import type { ClinicalRecordPayload } from '@/lib/clinical-documents/types/clinical-record'
import {
  applyClinicalSchemaConfig,
  isPsicanaliseSchemaKind,
  specialtyFromSchemaKind,
  type ClinicalSchemaConfig,
} from '@/lib/clinical-documents/types/clinical-schema-config'
import {
  isClinicalSpecialtyContext,
  type ClinicalSpecialtyContext,
} from '@/lib/clinical-documents/types/specialty-context'
import { normalizeFichaPayloadForSchema } from '@/lib/clinical-ficha/ficha-payload'
import { resolveBusinessPatientIdForFicha } from '@/lib/clinical-ficha/resolve-ficha-patient'

/*
 * Grava ficha clínica no negócio do `ctx` (contexto operacional já resolvido da sessão).
 * Profissional, atendimento e paciente vindos do input são conferidos aqui; numa ficha
 * existente só o conteúdo muda (profissional, paciente e atendimento ficam os da linha).
 * Nunca 'use server': a action pública é `saveClinicalFichaRecord` (actions/clinical-ficha.ts).
 */

const FICHA_NOT_FOUND = 'Ficha não encontrada.'
const NO_DERIVED_DOCS = { createdPrescription: false, createdTerm: false, createdDeclaration: false }

type SessionClient = Awaited<ReturnType<typeof createClient>>
type ExistingFicha = {
  id: string
  professional_id: string
  booking_id: string | null
  finalized_at: string | null
}
type FichaTarget = { existing: ExistingFicha | null; bookingId: string | null }

export type SaveClinicalFichaResult = {
  error?: string
  id?: string
  createdPrescription?: boolean
  createdTerm?: boolean
  createdDeclaration?: boolean
}

async function resolveClinicalSchemaForSave(
  businessId: string,
  schemaId: string,
  specialtyContext: ClinicalSpecialtyContext,
): Promise<{ error: string } | { schema: ProntuarioSchema }> {
  const schema = await getClinicalSchemaForBusiness(businessId, schemaId)
  if (!schema) return { error: 'Ficha clínica não encontrada.' }
  if (!schema.is_active) return { error: 'Esta ficha clínica não está ativa no negócio.' }
  if (specialtyFromSchemaKind(schema.schema_kind) !== specialtyContext) {
    return { error: 'Especialidade incompatível com a ficha selecionada.' }
  }
  return { schema }
}

const EXISTING_FICHA_SELECT = 'id, professional_id, booking_id, finalized_at'

async function loadExistingFichaById(
  supabase: SessionClient,
  ctx: OperationalCallerCtx,
  fichaId: string,
): Promise<ExistingFicha | null> {
  const { data } = await supabase
    .from('clinical_ficha_records')
    .select(EXISTING_FICHA_SELECT)
    .eq('id', fichaId)
    .eq('business_id', ctx.businessId)
    .maybeSingle()
  return (data as ExistingFicha | null) ?? null
}

async function loadRootFichaForBooking(
  supabase: SessionClient,
  ctx: OperationalCallerCtx,
  bookingId: string,
  schemaId: string,
): Promise<ExistingFicha | null> {
  const { data } = await supabase
    .from('clinical_ficha_records')
    .select(EXISTING_FICHA_SELECT)
    .eq('business_id', ctx.businessId)
    .eq('booking_id', bookingId)
    .eq('schema_id', schemaId)
    .is('parent_id', null)
    .maybeSingle()
  return (data as ExistingFicha | null) ?? null
}

/** Ficha existente (por id ou raiz do atendimento) e atendimento, já conferidos contra o ctx. */
async function resolveFichaTarget(
  supabase: SessionClient,
  ctx: OperationalCallerCtx,
  input: SaveClinicalFichaInput,
): Promise<{ error: string } | FichaTarget> {
  let existing: ExistingFicha | null = null
  if (input.id) {
    existing = await loadExistingFichaById(supabase, ctx, input.id)
    if (!existing || assertClinicalWriteScope(ctx, existing.professional_id)) {
      return { error: FICHA_NOT_FOUND }
    }
    if (existing.finalized_at) return { error: CLINICAL_FICHA_LOCKED_MESSAGE }
  }

  const bookingId = existing ? existing.booking_id : input.bookingId ?? null
  if (!bookingId) return { existing, bookingId: null }

  const bookingResult = await loadClinicalBookingInScope(supabase, ctx, bookingId)
  if ('error' in bookingResult) return bookingResult
  if (bookingResult.booking.session_ended_at) return { error: CLINICAL_FICHA_SESSION_ENDED_MESSAGE }

  if (!existing) {
    existing = await loadRootFichaForBooking(supabase, ctx, bookingId, input.schemaId)
    if (existing && assertClinicalWriteScope(ctx, existing.professional_id)) {
      return { error: FICHA_NOT_FOUND }
    }
    if (existing?.finalized_at) return { error: CLINICAL_FICHA_LOCKED_MESSAGE }
  }
  return { existing, bookingId }
}

async function ensureDerivedDocsAfterFichaSave(
  ctx: OperationalCallerCtx,
  bookingId: string | null,
  skip: boolean | undefined,
) {
  if (skip || !bookingId) return NO_DERIVED_DOCS
  try {
    const { ensureSessionDerivedClinicalDocuments } = await import(
      '@/lib/clinical-documents/session-clinical-records'
    )
    return await ensureSessionDerivedClinicalDocuments(ctx, bookingId)
  } catch (err) {
    console.error('[saveClinicalFichaRecord] ensure derived docs', err)
    return NO_DERIVED_DOCS
  }
}

function buildEncryptedContent(input: SaveClinicalFichaInput, schema: ProntuarioSchema) {
  const schemaKind = schema.schema_kind
  let typedPayload = normalizeFichaPayloadForSchema(schemaKind, input.payload)
  if (!input.id && schema.clinical_config && !isPsicanaliseSchemaKind(schemaKind)) {
    typedPayload = applyClinicalSchemaConfig(
      typedPayload as ClinicalRecordPayload,
      schema.clinical_config as ClinicalSchemaConfig,
    )
  }
  return {
    schema_id: input.schemaId,
    schema_name: schema.name.trim() || 'Ficha clínica',
    specialty_context: input.specialtyContext,
    payload_enc: encryptClinicalPayload(typedPayload),
    rendered_html_enc: encryptRenderedHtml(input.renderedHtml?.trim() ?? ''),
    updated_at: new Date().toISOString(),
  }
}

export async function saveClinicalFichaInScope(
  ctx: OperationalCallerCtx,
  input: SaveClinicalFichaInput,
): Promise<SaveClinicalFichaResult> {
  if (!isClinicalSpecialtyContext(input.specialtyContext)) {
    return { error: 'Especialidade inválida.' }
  }

  const schemaResult = await resolveClinicalSchemaForSave(
    ctx.businessId,
    input.schemaId,
    input.specialtyContext,
  )
  if ('error' in schemaResult) return { error: schemaResult.error }

  const gate = await requireBusinessOwnerPlanFeature(
    ctx.businessId,
    'prontuario',
    input.id ? 'update' : 'create',
  )
  if ('error' in gate) return { error: gate.error }

  const professionalGate = await assertClinicalProfessionalInBusiness(ctx, input.professionalId)
  if (professionalGate) return professionalGate

  const supabase = await createClient()
  const target = await resolveFichaTarget(supabase, ctx, input)
  if ('error' in target) return { error: target.error }

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Sessão expirada.' }

  const content = buildEncryptedContent(input, schemaResult.schema)
  let fichaId: string

  if (target.existing) {
    fichaId = target.existing.id
    const updated = await requireUpdatedRowId(
      supabase
        .from('clinical_ficha_records')
        .update(content)
        .eq('id', target.existing.id)
        .eq('business_id', ctx.businessId)
        .is('finalized_at', null),
      'Não foi possível salvar a ficha.',
    )
    if (updated.error) return updated
  } else {
    const patientResult = await resolveBusinessPatientIdForFicha(supabase, ctx.businessId, {
      ...input,
      bookingId: target.bookingId,
    })
    if ('error' in patientResult) return { error: patientResult.error }

    const { data, error } = await supabase
      .from('clinical_ficha_records')
      .insert({
        ...content,
        business_id: ctx.businessId,
        business_patient_id: patientResult.id,
        professional_id: input.professionalId,
        booking_id: target.bookingId,
        created_by: user.id,
        created_at: content.updated_at,
      })
      .select('id')
      .single()
    if (error || !data) return { error: 'Não foi possível criar a ficha.' }
    fichaId = data.id as string
  }

  const generated = await ensureDerivedDocsAfterFichaSave(ctx, target.bookingId, input.skipDerivedDocs)
  revalidatePath('/b/dashboard/records')
  return { id: fichaId, ...generated }
}
