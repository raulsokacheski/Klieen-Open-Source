'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/db-client/server'
import { getUserBusiness } from './business'
import { normalizeBrazilPhoneDigits } from '@/lib/phone/normalize-brazil-phone'
import { validateProntuarioFileUpload, isSafeProntuarioStoragePath } from '@/lib/prontuario/file-upload'
import { patientNamesMatch } from '@/lib/patients/patient-identity'
import {
  decryptModuleData,
  decryptText,
  encryptModuleData,
  encryptText,
} from '@/lib/actions/prontuario-crypto'
import type { EnsureProntuarioOptions } from '@/lib/prontuario/patient-context'
import { ensureProntuario } from '@/lib/actions/prontuario-ensure'
import { recordModuleDataChange } from '@/lib/prontuario/revision-log'
import {
  syncCpfToBusinessPatient,
  type CpfSyncResult,
} from '@/lib/actions/business-patient'
import { PERSONAL_INFO_FIELDS, type PersonalInfoKey } from '@/lib/prontuario/personal-info-fields'
import type { PersonalInfoSeed } from '@/lib/prontuario/personal-info-seed'
import {
  formatCpfForPersonalInfo,
  formatPersonProfileAddress,
  formatPhoneForPersonalInfo,
} from '@/lib/prontuario/personal-info-seed'
import { normalizePhoneDigits } from '@/lib/patients/business-patient'
import { normalizePatientNameForKey } from '@/lib/patients/patient-identity'
import {
  defaultClinicalSchemaConfig,
  defaultPsicanaliseSchemaConfig,
  isClinicalSchemaKind,
  isLegacyClinicalSchemaKind,
  isPsicanaliseSchemaKind,
  normalizeClinicalSchemaConfig,
  normalizePsicanaliseSchemaConfig,
  normalizeProntuarioSchemaKind,
  type ClinicalSchemaConfig,
  type PsicanaliseSchemaConfig,
  type ProntuarioSchemaKind,
} from '@/lib/clinical-documents/types/clinical-schema-config'
import { verifyPatientAccess } from '@/lib/patients/verify-patient-access'
import {
  CLINICAL_FILES_MODULE_SORT_ORDER,
  CLINICAL_FILES_MODULE_TITLE,
} from '@/lib/prontuario/clinical-files-module'
import { loadProntuarioSchemasForBusiness } from '@/lib/prontuario/schema-catalog'

async function requireProntuarioPlanWrite(
  businessId: string,
  mode: 'create' | 'update' = 'create',
): Promise<{ error: string } | null> {
  const { requireBusinessOwnerPlanFeature } = await import('@/lib/plans/plan-gates')
  const gate = await requireBusinessOwnerPlanFeature(businessId, 'prontuario', mode)
  if ('error' in gate) return { error: gate.error }
  return null
}

// ── Caller context ─────────────────────────────────────────────────────────────

type ProntuarioCallerCtx = { businessId: string; linkedProfId: string | null }

async function resolveCallerCtx(): Promise<ProntuarioCallerCtx | null> {
  const { resolveOperationalCallerCtx } = await import('@/lib/dashboard/caller-scope')
  const ctx = await resolveOperationalCallerCtx()
  if (!ctx) return null
  // Secretariado pode preencher ficha modular no pré-atendimento (escopo assistido via RLS/actions).
  return { businessId: ctx.businessId, linkedProfId: ctx.linkedProfId }
}

// ── Types ─────────────────────────────────────────────────────────────────────

export type ProntuarioModuleType =
  | 'personal_info'
  | 'notes'
  | 'files'
  | 'custom_form'
  | 'evolucao'

export type ProntuarioFieldType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'date'
  | 'select'
  | 'checkbox'

export interface SchemaField {
  id: string
  module_id: string
  label: string
  field_type: ProntuarioFieldType
  placeholder: string | null
  options: string[] | null
  is_required: boolean
  sort_order: number
  col_span: 1 | 2 | 3
}

export interface SchemaModule {
  id: string
  schema_id: string
  module_type: ProntuarioModuleType
  title: string | null
  sort_order: number
  config: Record<string, unknown>
  fields: SchemaField[]
}

export interface ProntuarioSchema {
  id: string
  business_id: string
  name: string
  description: string | null
  color: string
  is_active: boolean
  sort_order: number
  schema_kind: ProntuarioSchemaKind
  clinical_config: ClinicalSchemaConfig | null
  created_at: string
  deleted_at?: string | null
  modules: SchemaModule[]
}

export interface NoteEntry {
  id: string
  module_id: string
  content: string
  created_at: string
  booking_id?: string | null
  has_revisions?: boolean
  amended_at?: string | null
}

export interface FileEntry {
  id: string
  module_id: string
  file_name: string
  file_path: string
  file_size: number | null
  mime_type: string | null
  created_at: string
  booking_id?: string | null
  has_revisions?: boolean
  amended_at?: string | null
}

export interface EvolucaoEntry {
  id: string
  module_id: string
  content: string
  session_date: string | null
  booking_id: string | null
  created_at: string
  has_revisions?: boolean
  amended_at?: string | null
}

export interface EncounterClinicalBundle {
  bookingId: string
  preferredDate: string | null
  serviceName: string | null
  sessionEndedAt: string | null
  snapshots: Record<string, Record<string, unknown>>
  notes: NoteEntry[]
  files: FileEntry[]
  evolucao: EvolucaoEntry[]
}

export interface PatientProntuario {
  id: string
  schema_id: string
  schema: ProntuarioSchema
  /** Cadastro mestre: personal_info e custom_form fora de sessão */
  moduleData: Record<string, Record<string, unknown>>
  notes: NoteEntry[]
  files: FileEntry[]
  evolucao: EvolucaoEntry[]
  encounters: EncounterClinicalBundle[]
}

export type SchemaFormState = { error: string } | { success: true; id?: string } | undefined

// ── Helpers ────────────────────────────────────────────────────────────────────

function normalizePhone(phone: string): string {
  return normalizeBrazilPhoneDigits(phone)
}

function revalidateRecords() {
  revalidatePath('/b/dashboard/records')
}

// ── Schema CRUD ────────────────────────────────────────────────────────────────

/** Catálogo do negócio da sessão; servidor com negócio já resolvido usa `loadProntuarioSchemasForBusiness`. */
export async function getProntuarioSchemas(): Promise<ProntuarioSchema[]> {
  const business = await getUserBusiness()
  if (!business) return []
  return loadProntuarioSchemasForBusiness(business.id)
}

export type ClinicalSchemaMetaInput = {
  name?: string
  description?: string | null
  color?: string
}

export async function saveClinicalSchemaConfig(
  schemaId: string,
  config: ClinicalSchemaConfig | PsicanaliseSchemaConfig,
  meta?: ClinicalSchemaMetaInput,
): Promise<{ error?: string }> {
  const business = await getUserBusiness()
  if (!business) return { error: 'Negócio não encontrado.' }

  const writeGate = await requireProntuarioPlanWrite(business.id, 'update')
  if (writeGate) return { error: writeGate.error }

  const supabase = await createClient()
  const { data: schema } = await supabase
    .from('prontuario_schemas')
    .select('id, schema_kind')
    .eq('id', schemaId)
    .eq('business_id', business.id)
    .maybeSingle()

  if (!schema) return { error: 'Ficha não encontrada.' }

  const kind = normalizeProntuarioSchemaKind(
    (schema as { schema_kind?: unknown }).schema_kind,
  )
  if (!isClinicalSchemaKind(kind)) {
    return { error: 'Esta ficha não é uma ficha clínica estruturada.' }
  }

  const normalized = isPsicanaliseSchemaKind(kind)
    ? normalizePsicanaliseSchemaConfig(config)
    : normalizeClinicalSchemaConfig(config as ClinicalSchemaConfig)
  const updatePayload: Record<string, unknown> = {
    clinical_config: normalized,
    updated_at: new Date().toISOString(),
  }

  if (meta?.name !== undefined) {
    const name = meta.name.trim()
    if (!name) return { error: 'Nome da ficha é obrigatório.' }
    updatePayload.name = name
  }
  if (meta?.description !== undefined) {
    updatePayload.description = meta.description?.trim() || null
  }
  if (meta?.color !== undefined) {
    updatePayload.color = meta.color.trim() || '#006B7D'
  }

  const { error } = await supabase
    .from('prontuario_schemas')
    .update(updatePayload)
    .eq('id', schemaId)
    .eq('business_id', business.id)

  if (error) return { error: 'Não foi possível salvar a configuração.' }
  revalidateRecords()
  revalidatePath('/p/dashboard')
  return {}
}

/** Nova ficha clínica estruturada (Optometrista / clinical_saude_ocular) — múltiplas por negócio, cada uma com seções próprias. */
export async function createClinicalSchema(input: {
  name: string
  description?: string | null
  color?: string
}): Promise<{ id: string } | { error: string }> {
  const business = await getUserBusiness()
  if (!business) return { error: 'Negócio não encontrado.' }

  const { requireBusinessOwnerPlanFeature } = await import('@/lib/plans/plan-gates')
  const gate = await requireBusinessOwnerPlanFeature(business.id, 'prontuario', 'create')
  if ('error' in gate) return { error: gate.error }

  const name = input.name.trim()
  if (!name) return { error: 'Nome da ficha é obrigatório.' }

  const supabase = await createClient()
  const { data: siblings } = await supabase
    .from('prontuario_schemas')
    .select('sort_order')
    .eq('business_id', business.id)
    .order('sort_order', { ascending: false })
    .limit(1)

  const maxSort = siblings?.[0]?.sort_order ?? 0
  const defaultConfig = defaultClinicalSchemaConfig()

  const { data, error } = await supabase
    .from('prontuario_schemas')
    .insert({
      business_id: business.id,
      name,
      description: input.description?.trim() || null,
      color: input.color?.trim() || '#006B7D',
      sort_order: Math.max(maxSort + 1, 900),
      schema_kind: 'clinical_saude_ocular',
      clinical_config: defaultConfig,
      is_active: true,
    })
    .select('id')
    .single()

  if (error || !data) return { error: 'Erro ao criar ficha clínica.' }

  const { error: filesModuleError } = await supabase.from('prontuario_schema_modules').insert({
    schema_id: data.id,
    module_type: 'files',
    title: CLINICAL_FILES_MODULE_TITLE,
    sort_order: CLINICAL_FILES_MODULE_SORT_ORDER,
    config: {},
  })
  if (filesModuleError) {
    console.error('[createClinicalSchema] files module', filesModuleError.message)
  }

  revalidateRecords()
  return { id: data.id }
}

/** Nova ficha clínica estruturada (Psicanálise) — declaração e recibo, sem receita. */
export async function createPsicanaliseClinicalSchema(input: {
  name: string
  description?: string | null
  color?: string
}): Promise<{ id: string } | { error: string }> {
  const business = await getUserBusiness()
  if (!business) return { error: 'Negócio não encontrado.' }

  const { requireBusinessOwnerPlanFeature } = await import('@/lib/plans/plan-gates')
  const gate = await requireBusinessOwnerPlanFeature(business.id, 'prontuario', 'create')
  if ('error' in gate) return { error: gate.error }

  const name = input.name.trim()
  if (!name) return { error: 'Nome da ficha é obrigatório.' }

  const supabase = await createClient()
  const { data: siblings } = await supabase
    .from('prontuario_schemas')
    .select('sort_order')
    .eq('business_id', business.id)
    .order('sort_order', { ascending: false })
    .limit(1)

  const maxSort = siblings?.[0]?.sort_order ?? 0
  const defaultConfig = defaultPsicanaliseSchemaConfig()

  const { data, error } = await supabase
    .from('prontuario_schemas')
    .insert({
      business_id: business.id,
      name,
      description: input.description?.trim() || null,
      color: input.color?.trim() || '#5B4B8A',
      sort_order: Math.max(maxSort + 1, 900),
      schema_kind: 'clinical_psicanalise',
      clinical_config: defaultConfig,
      is_active: true,
    })
    .select('id')
    .single()

  if (error || !data) return { error: 'Erro ao criar ficha clínica.' }

  const { error: filesModuleError } = await supabase.from('prontuario_schema_modules').insert({
    schema_id: data.id,
    module_type: 'files',
    title: CLINICAL_FILES_MODULE_TITLE,
    sort_order: CLINICAL_FILES_MODULE_SORT_ORDER,
    config: {},
  })
  if (filesModuleError) {
    console.error('[createPsicanaliseClinicalSchema] files module', filesModuleError.message)
  }

  revalidateRecords()
  return { id: data.id }
}

export async function getClinicalProntuarioSchema(
  schemaId: string,
): Promise<ProntuarioSchema | null> {
  const { resolveOperationalCallerCtx } = await import('@/lib/dashboard/caller-scope')
  const ctx = await resolveOperationalCallerCtx()
  if (!ctx) return null
  const { getClinicalSchemaForBusiness } = await import(
    '@/lib/clinical-documents/clinical-schema-access'
  )
  return getClinicalSchemaForBusiness(ctx.businessId, schemaId)
}

export async function canUseClinicalPrescription(professionalId: string): Promise<boolean> {
  const { resolveOperationalCallerCtx } = await import('@/lib/dashboard/caller-scope')
  const ctx = await resolveOperationalCallerCtx()
  if (!ctx) return false
  const { canUseClinicalPrescriptionInScope } = await import(
    '@/lib/clinical-documents/clinical-schema-access'
  )
  return canUseClinicalPrescriptionInScope(ctx, professionalId)
}

export async function saveSchema(
  _prev: SchemaFormState,
  formData: FormData,
): Promise<SchemaFormState> {
  const business = await getUserBusiness()
  if (!business) return { error: 'Negócio não encontrado.' }

  const id          = (formData.get('id') as string | null)?.trim() ?? ''
  const name        = (formData.get('name') as string | null)?.trim() ?? ''
  const description = (formData.get('description') as string | null)?.trim() || null
  const color       = (formData.get('color') as string | null)?.trim() || '#005061'

  if (!name) return { error: 'Nome do prontuário é obrigatório.' }

  const writeGate = await requireProntuarioPlanWrite(business.id, id ? 'update' : 'create')
  if (writeGate) return { error: writeGate.error }

  const supabase = await createClient()

  if (id) {
    const { error } = await supabase
      .from('prontuario_schemas')
      .update({ name, description, color, updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('business_id', business.id)
    if (error) return { error: 'Erro ao atualizar prontuário.' }
    revalidateRecords()
    return { success: true, id }
  }

  const { data: inserted, error } = await supabase
    .from('prontuario_schemas')
    .insert({ business_id: business.id, name, description, color })
    .select('id')
    .single()
  if (error || !inserted) return { error: 'Erro ao criar prontuário.' }

  revalidateRecords()
  return { success: true, id: inserted.id }
}

export async function createSchema(input: {
  name: string
  description?: string | null
  color?: string
}): Promise<{ id: string } | { error: string }> {
  const business = await getUserBusiness()
  if (!business) return { error: 'Negócio não encontrado.' }

  const { requireBusinessOwnerPlanFeature } = await import('@/lib/plans/plan-gates')
  const gate = await requireBusinessOwnerPlanFeature(business.id, 'prontuario', 'create')
  if ('error' in gate) return { error: gate.error }

  const name = input.name.trim()
  if (!name) return { error: 'Nome da ficha é obrigatório.' }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('prontuario_schemas')
    .insert({
      business_id: business.id,
      name,
      description: input.description?.trim() || null,
      color: input.color?.trim() || '#005061',
    })
    .select('id')
    .single()

  if (error || !data) return { error: 'Erro ao criar ficha.' }
  revalidateRecords()
  return { id: data.id }
}

export async function deleteSchema(
  id: string,
): Promise<{ error?: string; mode?: 'archived' | 'removed' }> {
  const business = await getUserBusiness()
  if (!business) return { error: 'Negócio não encontrado.' }

  const writeGate = await requireProntuarioPlanWrite(business.id, 'update')
  if (writeGate) return { error: writeGate.error }

  const supabase = await createClient()
  const { data: schema } = await supabase
    .from('prontuario_schemas')
    .select('schema_kind, deleted_at')
    .eq('id', id)
    .eq('business_id', business.id)
    .is('deleted_at', null)
    .maybeSingle()

  if (!schema) return { error: 'Ficha não encontrada.' }
  const kind = normalizeProntuarioSchemaKind(
    (schema as { schema_kind?: unknown }).schema_kind,
  )
  if (isLegacyClinicalSchemaKind(kind)) {
    return { error: 'Fichas clínicas legadas não podem ser excluídas por aqui — contate o suporte se necessário.' }
  }

  const stats = await getClinicalSchemaDeleteStats(id)
  if ('error' in stats) return { error: stats.error }

  const hasLinkedData =
    stats.modularProntuarioCount > 0 || stats.fichaRecordCount > 0

  const { data: professionals } = await supabase
    .from('business_professionals')
    .select('id, prontuario_schema_ids')
    .eq('business_id', business.id)
    .not('prontuario_schema_ids', 'is', null)

  for (const row of professionals ?? []) {
    const ids = (row.prontuario_schema_ids as string[] | null) ?? []
    if (!ids.includes(id)) continue
    const next = ids.filter(schemaId => schemaId !== id)
    await supabase
      .from('business_professionals')
      .update({ prontuario_schema_ids: next.length > 0 ? next : null })
      .eq('id', row.id)
      .eq('business_id', business.id)
  }

  if (hasLinkedData) {
    const { error } = await supabase
      .from('prontuario_schemas')
      .update({
        deleted_at: new Date().toISOString(),
        is_active: false,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .eq('business_id', business.id)
      .is('deleted_at', null)

    if (error) return { error: 'Erro ao excluir prontuário.' }
    revalidateRecords()
    return { mode: 'archived' }
  }

  const { error } = await supabase
    .from('prontuario_schemas')
    .delete()
    .eq('id', id)
    .eq('business_id', business.id)

  if (error) return { error: 'Erro ao excluir prontuário.' }
  revalidateRecords()
  return { mode: 'removed' }
}

export async function getClinicalSchemaDeleteStats(schemaId: string): Promise<
  | {
      fichaRecordCount: number
      distinctBookingCount: number
      modularProntuarioCount: number
    }
  | { error: string }
> {
  const business = await getUserBusiness()
  if (!business) return { error: 'Negócio não encontrado.' }

  const { requireBusinessOwnerPlanFeature } = await import('@/lib/plans/plan-gates')
  const gate = await requireBusinessOwnerPlanFeature(business.id, 'prontuario', 'read')
  if ('error' in gate) return { error: gate.error }

  const supabase = await createClient()

  const [{ count: fichaCount }, { data: bookingRows }, { count: modularCount }] =
    await Promise.all([
      supabase
        .from('clinical_ficha_records')
        .select('id', { count: 'exact', head: true })
        .eq('business_id', business.id)
        .eq('schema_id', schemaId)
        .is('parent_id', null),
      supabase
        .from('clinical_ficha_records')
        .select('booking_id')
        .eq('business_id', business.id)
        .eq('schema_id', schemaId)
        .not('booking_id', 'is', null),
      supabase
        .from('patient_prontuarios')
        .select('id', { count: 'exact', head: true })
        .eq('business_id', business.id)
        .eq('schema_id', schemaId),
    ])

  const distinctBookingCount = new Set(
    (bookingRows ?? [])
      .map(row => row.booking_id as string | null)
      .filter(Boolean),
  ).size

  return {
    fichaRecordCount: fichaCount ?? 0,
    distinctBookingCount,
    modularProntuarioCount: modularCount ?? 0,
  }
}

export async function toggleSchema(
  id: string,
  isActive: boolean,
): Promise<{ error?: string }> {
  const business = await getUserBusiness()
  if (!business) return { error: 'Negócio não encontrado.' }

  const writeGate = await requireProntuarioPlanWrite(business.id, 'update')
  if (writeGate) return { error: writeGate.error }

  const supabase = await createClient()
  const { error } = await supabase
    .from('prontuario_schemas')
    .update({ is_active: isActive })
    .eq('id', id)
    .eq('business_id', business.id)
    .is('deleted_at', null)

  if (error) return { error: 'Erro ao atualizar prontuário.' }
  revalidateRecords()
  return {}
}

// ── Module CRUD ────────────────────────────────────────────────────────────────

export async function saveModules(
  schemaId: string,
  modules: Array<{
    id?: string
    module_type: ProntuarioModuleType
    title: string | null
    sort_order: number
    config?: Record<string, unknown>
    fields?: Array<{
      id?: string
      label: string
      field_type: ProntuarioFieldType
      placeholder: string | null
      options: string[] | null
      is_required: boolean
      sort_order: number
      col_span: 1 | 2 | 3
    }>
  }>,
): Promise<{ error?: string }> {
  const business = await getUserBusiness()
  if (!business) return { error: 'Negócio não encontrado.' }

  const writeGate = await requireProntuarioPlanWrite(business.id, 'update')
  if (writeGate) return { error: writeGate.error }

  const supabase = await createClient()

  // Verify schema belongs to business
  const { data: schema } = await supabase
    .from('prontuario_schemas')
    .select('id, schema_kind')
    .eq('id', schemaId)
    .eq('business_id', business.id)
    .single()
  if (!schema) return { error: 'Prontuário não encontrado.' }

  const kind = normalizeProntuarioSchemaKind(
    (schema as { schema_kind?: unknown }).schema_kind,
  )
  if (isClinicalSchemaKind(kind)) {
    return { error: 'Fichas clínicas estruturadas não usam o construtor modular.' }
  }

  const { data: existingModules } = await supabase
    .from('prontuario_schema_modules')
    .select('id')
    .eq('schema_id', schemaId)

  const incomingIds = new Set(modules.filter(m => m.id).map(m => m.id!))
  const moduleIdsToDelete = (existingModules ?? [])
    .map(m => m.id)
    .filter(id => !incomingIds.has(id))

  if (moduleIdsToDelete.length > 0) {
    await supabase.from('prontuario_schema_modules').delete().in('id', moduleIdsToDelete)
  }

  for (const mod of modules) {
    let moduleId = mod.id

    if (moduleId) {
      await supabase
        .from('prontuario_schema_modules')
        .update({
          module_type: mod.module_type,
          title: mod.title,
          sort_order: mod.sort_order,
          config: mod.config ?? {},
        })
        .eq('id', moduleId)
    } else {
      const { data: inserted } = await supabase
        .from('prontuario_schema_modules')
        .insert({
          schema_id: schemaId,
          module_type: mod.module_type,
          title: mod.title,
          sort_order: mod.sort_order,
          config: mod.config ?? {},
        })
        .select('id')
        .single()
      moduleId = inserted?.id
    }

    if (!moduleId) continue

    if (mod.module_type === 'custom_form') {
      const fields = mod.fields ?? []
      const { data: existingFields } = await supabase
        .from('prontuario_schema_fields')
        .select('id')
        .eq('module_id', moduleId)

      const incomingFieldIds = new Set(fields.filter(f => f.id).map(f => f.id!))
      const fieldIdsToDelete = (existingFields ?? [])
        .map(f => f.id)
        .filter(id => !incomingFieldIds.has(id))

      if (fieldIdsToDelete.length > 0) {
        await supabase.from('prontuario_schema_fields').delete().in('id', fieldIdsToDelete)
      }

      for (const field of fields) {
        if (field.id) {
          await supabase
            .from('prontuario_schema_fields')
            .update({
              label: field.label,
              field_type: field.field_type,
              placeholder: field.placeholder,
              options: field.options,
              is_required: field.is_required,
              sort_order: field.sort_order,
              col_span: field.col_span,
            })
            .eq('id', field.id)
        } else {
          await supabase.from('prontuario_schema_fields').insert({
            module_id: moduleId,
            label: field.label,
            field_type: field.field_type,
            placeholder: field.placeholder,
            options: field.options,
            is_required: field.is_required,
            sort_order: field.sort_order,
            col_span: field.col_span,
          })
        }
      }
    }
  }

  revalidateRecords()
  return {}
}

type SchemaMetaInput = {
  name: string
  description: string | null
  color: string
}

type SaveModulesInput = Parameters<typeof saveModules>[1]

export async function saveSchemaWithModules(
  schemaId: string,
  meta: SchemaMetaInput,
  modules: SaveModulesInput,
): Promise<{ error?: string }> {
  const business = await getUserBusiness()
  if (!business) return { error: 'Negócio não encontrado.' }

  const writeGate = await requireProntuarioPlanWrite(business.id, 'update')
  if (writeGate) return { error: writeGate.error }

  const name = meta.name.trim()
  if (!name) return { error: 'Nome da ficha é obrigatório.' }

  const supabase = await createClient()
  const { data: schema } = await supabase
    .from('prontuario_schemas')
    .select('id')
    .eq('id', schemaId)
    .eq('business_id', business.id)
    .single()

  if (!schema) return { error: 'Ficha não encontrada.' }

  const { error: metaError } = await supabase
    .from('prontuario_schemas')
    .update({
      name,
      description: meta.description,
      color: meta.color,
      updated_at: new Date().toISOString(),
    })
    .eq('id', schemaId)
    .eq('business_id', business.id)

  if (metaError) return { error: 'Erro ao salvar informações da ficha.' }

  return saveModules(schemaId, modules)
}

export type ProntuarioSchemaNavSummary = {
  id: string
  name: string
  color: string
  is_active: boolean
}

export async function getProntuarioSchemasNavSummary(): Promise<ProntuarioSchemaNavSummary[]> {
  const { resolveNavBusinessId } = await import('@/lib/secretariado/b-dashboard-context')
  const businessId = await resolveNavBusinessId()
  if (!businessId) return []

  const supabase = await createClient()
  const { data } = await supabase
    .from('prontuario_schemas')
    .select('id, name, color, is_active, schema_kind')
    .eq('business_id', businessId)
    .is('deleted_at', null)
    .order('is_active', { ascending: false })
    .order('name')

  return (data ?? [])
    .filter(
      row =>
        !isLegacyClinicalSchemaKind(
          normalizeProntuarioSchemaKind((row as { schema_kind?: unknown }).schema_kind),
        ),
    )
    .map(({ id, name, color, is_active }) => ({ id, name, color, is_active }))
}

// ── Patient prontuário instances ───────────────────────────────────────────────

export async function getPatientProntuarios(
  patientPhone: string,
  patientName: string,
  allowedSchemaIds?: string[],
  activeBookingId?: string,
): Promise<PatientProntuario[]> {
  const ctx = await resolveCallerCtx()
  if (!ctx) return []

  const name = patientName.trim()
  if (
    ctx.linkedProfId &&
    name &&
    !(await verifyPatientAccess(ctx.businessId, ctx.linkedProfId, patientPhone, name))
  ) {
    return []
  }

  const supabase = await createClient()
  const phone = normalizePhone(patientPhone)

  // Inclui arquivadas para histórico; catálogo novo usa só ativas sem deleted_at.
  const schemas = await loadProntuarioSchemasForBusiness(ctx.businessId, { includeDeleted: true })
  const nonLegacy = schemas.filter(s => !isLegacyClinicalSchemaKind(s.schema_kind))

  let writableSchemas = nonLegacy.filter(s => s.is_active && !s.deleted_at)

  // When the professional has a preference, restrict writable schemas to those only
  if (allowedSchemaIds && allowedSchemaIds.length > 0) {
    const allowed = new Set(allowedSchemaIds)
    writableSchemas = writableSchemas.filter(s => allowed.has(s.id))
  }

  const modularCandidates = nonLegacy.filter(s => !isClinicalSchemaKind(s.schema_kind))
  const modularCandidateIds = modularCandidates.map(s => s.id)
  const clinicalWritableIds = writableSchemas
    .filter(s => isClinicalSchemaKind(s.schema_kind))
    .map(s => s.id)
  const lookupSchemaIds = [...new Set([...modularCandidateIds, ...clinicalWritableIds])]

  const instanceBySchema: Record<string, string> = {}
  if (name && lookupSchemaIds.length > 0) {
    const { data: instanceRows } = await supabase
      .from('patient_prontuarios')
      .select('id, schema_id, patient_name')
      .eq('business_id', ctx.businessId)
      .eq('patient_phone', phone)
      .in('schema_id', lookupSchemaIds)

    for (const inst of instanceRows ?? []) {
      if (patientNamesMatch(String(inst.patient_name ?? ''), name)) {
        instanceBySchema[inst.schema_id] = inst.id
      }
    }
  }

  // Histórico: fichas arquivadas/inativas que o paciente já tem
  const historySchemas = name
    ? modularCandidates.filter(
        s =>
          Boolean(instanceBySchema[s.id]) &&
          !writableSchemas.some(w => w.id === s.id),
      )
    : []

  const activeSchemas = [...writableSchemas, ...historySchemas]

  if (!activeSchemas.length) return []

  const result: PatientProntuario[] = []

  for (const schema of writableSchemas) {
    if (!isClinicalSchemaKind(schema.schema_kind)) continue

    const prontuarioId = name ? instanceBySchema[schema.id] : undefined
    if (!prontuarioId) {
      result.push({
        id: '',
        schema_id: schema.id,
        schema,
        moduleData: {},
        notes: [],
        files: [],
        evolucao: [],
        encounters: [],
      })
      continue
    }

    const { data: filesRows } = await supabase
      .from('prontuario_file_entries')
      .select(
        'id, module_id, file_name, file_path, file_size, mime_type, created_at, booking_id, has_revisions, amended_at',
      )
      .eq('prontuario_id', prontuarioId)
      .order('created_at', { ascending: false })

    const files = (filesRows ?? []) as FileEntry[]
    const bookingIds = new Set<string>()
    if (activeBookingId) bookingIds.add(activeBookingId)
    for (const f of files) if (f.booking_id) bookingIds.add(f.booking_id)

    const bookingMeta = new Map<
      string,
      {
        preferredDate: string | null
        serviceName: string | null
        sessionEndedAt: string | null
      }
    >()
    if (bookingIds.size > 0) {
      const { data: bookings } = await supabase
        .from('booking_requests')
        .select('id, preferred_date, service_name, session_ended_at')
        .in('id', Array.from(bookingIds))
      for (const b of bookings ?? []) {
        bookingMeta.set(b.id, {
          preferredDate: b.preferred_date,
          serviceName: b.service_name,
          sessionEndedAt: b.session_ended_at,
        })
      }
    }

    function clinicalFilesForEncounter(encounterBookingId: string): FileEntry[] {
      const linked = files.filter(f => f.booking_id === encounterBookingId)
      if (activeBookingId === encounterBookingId) {
        const orphans = files.filter(f => !f.booking_id)
        const byId = new Map<string, FileEntry>()
        for (const f of [...linked, ...orphans]) byId.set(f.id, f)
        return [...byId.values()].sort((a, b) => b.created_at.localeCompare(a.created_at))
      }
      return linked.sort((a, b) => b.created_at.localeCompare(a.created_at))
    }

    const encounters: EncounterClinicalBundle[] = Array.from(bookingIds).map(bookingId => {
      const meta = bookingMeta.get(bookingId)
      return {
        bookingId,
        preferredDate: meta?.preferredDate ?? null,
        serviceName: meta?.serviceName ?? null,
        sessionEndedAt: meta?.sessionEndedAt ?? null,
        snapshots: {},
        notes: [],
        files: clinicalFilesForEncounter(bookingId),
        evolucao: [],
      }
    })

    encounters.sort((a, b) => {
      const da = a.preferredDate ?? a.sessionEndedAt ?? ''
      const db = b.preferredDate ?? b.sessionEndedAt ?? ''
      return db.localeCompare(da)
    })

    result.push({
      id: prontuarioId,
      schema_id: schema.id,
      schema,
      moduleData: {},
      notes: [],
      files: files.filter(f => !f.booking_id),
      evolucao: [],
      encounters,
    })
  }

  if (!name) return result

  for (const schema of activeSchemas) {
    if (isClinicalSchemaKind(schema.schema_kind)) {
      continue
    }

    const prontuarioId = instanceBySchema[schema.id]

    if (!prontuarioId) {
      if (schema.deleted_at || !writableSchemas.some(w => w.id === schema.id)) continue
      result.push({
        id: '',
        schema_id: schema.id,
        schema,
        moduleData: {},
        notes: [],
        files: [],
        evolucao: [],
        encounters: [],
      })
      continue
    }

    const [moduleDataRes, notesRes, filesRes, evolucaoRes, snapshotsRes] = await Promise.all([
      supabase
        .from('prontuario_module_data')
        .select('id, module_id, data, has_revisions, amended_at')
        .eq('prontuario_id', prontuarioId),
      supabase
        .from('prontuario_note_entries')
        .select('id, module_id, content, created_at, booking_id, has_revisions, amended_at')
        .eq('prontuario_id', prontuarioId)
        .order('created_at', { ascending: false }),
      supabase
        .from('prontuario_file_entries')
        .select('id, module_id, file_name, file_path, file_size, mime_type, created_at, booking_id, has_revisions, amended_at')
        .eq('prontuario_id', prontuarioId)
        .order('created_at', { ascending: false }),
      supabase
        .from('prontuario_evolucao_entries')
        .select('id, module_id, content, session_date, booking_id, created_at, has_revisions, amended_at')
        .eq('prontuario_id', prontuarioId)
        .order('created_at', { ascending: false }),
      supabase
        .from('prontuario_encounter_snapshots')
        .select('booking_id, module_id, data, finalized_at')
        .eq('prontuario_id', prontuarioId),
    ])

    const moduleData: Record<string, Record<string, unknown>> = {}
    for (const row of moduleDataRes.data ?? []) {
      moduleData[row.module_id] = decryptModuleData(row.data as Record<string, unknown>)
    }

    const notes: NoteEntry[] = (notesRes.data ?? []).map(n => ({
      ...n,
      content: decryptText(n.content),
    })) as NoteEntry[]

    const evolucao: EvolucaoEntry[] = (evolucaoRes.data ?? []).map(e => ({
      ...e,
      content: decryptText(e.content),
    })) as EvolucaoEntry[]

    const files = (filesRes.data ?? []) as FileEntry[]

    const bookingIds = new Set<string>()
    if (activeBookingId) bookingIds.add(activeBookingId)
    for (const n of notes) if (n.booking_id) bookingIds.add(n.booking_id)
    for (const f of files) if (f.booking_id) bookingIds.add(f.booking_id)
    for (const e of evolucao) if (e.booking_id) bookingIds.add(e.booking_id)
    for (const s of snapshotsRes.data ?? []) bookingIds.add(s.booking_id)

    const bookingMeta = new Map<
      string,
      {
        preferredDate: string | null
        serviceName: string | null
        sessionStartedAt: string | null
        sessionEndedAt: string | null
      }
    >()
    if (bookingIds.size > 0) {
      const { data: bookings } = await supabase
        .from('booking_requests')
        .select('id, preferred_date, service_name, session_started_at, session_ended_at')
        .in('id', Array.from(bookingIds))
      for (const b of bookings ?? []) {
        bookingMeta.set(b.id, {
          preferredDate: b.preferred_date,
          serviceName: b.service_name,
          sessionStartedAt: b.session_started_at,
          sessionEndedAt: b.session_ended_at,
        })
      }
    }

    function filesForEncounter(encounterBookingId: string): FileEntry[] {
      const linked = files.filter(f => f.booking_id === encounterBookingId)

      // Atendimento aberto na sessão: incluir também arquivos ainda sem booking_id
      if (activeBookingId === encounterBookingId) {
        const orphans = files.filter(f => !f.booking_id)
        const byId = new Map<string, FileEntry>()
        for (const f of [...linked, ...orphans]) byId.set(f.id, f)
        return [...byId.values()].sort((a, b) => b.created_at.localeCompare(a.created_at))
      }

      return linked.sort((a, b) => b.created_at.localeCompare(a.created_at))
    }

    const encounters: EncounterClinicalBundle[] = Array.from(bookingIds).map(bookingId => {
      const meta = bookingMeta.get(bookingId)
      const snapshots: Record<string, Record<string, unknown>> = {}
      for (const row of snapshotsRes.data ?? []) {
        if (row.booking_id === bookingId) {
          snapshots[row.module_id] = decryptModuleData(row.data as Record<string, unknown>)
        }
      }
      return {
        bookingId,
        preferredDate: meta?.preferredDate ?? null,
        serviceName: meta?.serviceName ?? null,
        sessionEndedAt: meta?.sessionEndedAt ?? null,
        snapshots,
        notes: notes.filter(n => n.booking_id === bookingId),
        files: filesForEncounter(bookingId),
        evolucao: evolucao.filter(e => e.booking_id === bookingId),
      }
    })

    encounters.sort((a, b) => {
      const da = a.preferredDate ?? a.sessionEndedAt ?? ''
      const db = b.preferredDate ?? b.sessionEndedAt ?? ''
      return db.localeCompare(da)
    })

    result.push({
      id: prontuarioId,
      schema_id: schema.id,
      schema,
      moduleData,
      notes: notes.filter(n => !n.booking_id),
      files: files.filter(f => !f.booking_id),
      evolucao: evolucao.filter(e => !e.booking_id),
      encounters,
    })
  }

  return result
}

// ── Cadastro → ficha clínica (pré-preenchimento) ───────────────────────────────

async function mergePersonProfileIntoSeed(
  supabase: Awaited<ReturnType<typeof createClient>>,
  profileId: string,
  seed: PersonalInfoSeed,
): Promise<void> {
  const { data } = await supabase
    .from('user_person_profiles')
    .select(
      'full_name, phone, birth_date, address_cep, address_logradouro, address_numero, address_complemento, address_bairro, address_cidade, address_estado',
    )
    .eq('id', profileId)
    .maybeSingle()

  if (!data) return

  if (!seed.birthdate?.trim() && data.birth_date) {
    seed.birthdate = String(data.birth_date)
  }
  if (!seed.city?.trim() && data.address_cidade) {
    seed.city = String(data.address_cidade).trim()
  }
  if (!seed.address?.trim()) {
    const address = formatPersonProfileAddress(data)
    if (address) seed.address = address
  }
  if (!seed.name?.trim() && data.full_name) {
    seed.name = String(data.full_name).trim()
  }
  if (!seed.phone?.trim() && data.phone) {
    seed.phone = formatPhoneForPersonalInfo(String(data.phone))
  }
}

/** Dados do cadastro canônico do paciente para pré-preencher a ficha clínica. */
export async function getPersonalInfoRegistrationSeed(
  patientPhone: string,
  patientName: string,
  businessPatientId?: string | null,
): Promise<PersonalInfoSeed> {
  const ctx = await resolveCallerCtx()
  const seed: PersonalInfoSeed = {}

  const nameFallback = patientName.trim()
  const phoneFallback = formatPhoneForPersonalInfo(patientPhone)
  if (nameFallback) seed.name = nameFallback
  if (phoneFallback) seed.phone = phoneFallback

  if (!ctx) return seed

  const supabase = await createClient()
  let patientId = businessPatientId?.trim() || null

  if (!patientId) {
    const phoneDigits = normalizePhoneDigits(patientPhone)
    const normalizedName = normalizePatientNameForKey(patientName)
    if (phoneDigits && normalizedName) {
      const { data: alias } = await supabase
        .from('patient_identity_aliases')
        .select('business_patient_id')
        .eq('business_id', ctx.businessId)
        .eq('phone_digits', phoneDigits)
        .eq('normalized_name', normalizedName)
        .maybeSingle()
      patientId = alias?.business_patient_id ?? null
    }
  }

  if (patientId) {
    const { data: bp } = await supabase
      .from('business_patients')
      .select('canonical_name, canonical_phone, cpf_digits, city, person_profile_id')
      .eq('id', patientId)
      .eq('business_id', ctx.businessId)
      .maybeSingle()

    if (bp) {
      if (bp.canonical_name) seed.name = String(bp.canonical_name).trim()
      if (bp.canonical_phone) seed.phone = formatPhoneForPersonalInfo(String(bp.canonical_phone))
      if (bp.cpf_digits) seed.cpf = formatCpfForPersonalInfo(String(bp.cpf_digits))
      if (!seed.city?.trim() && bp.city) seed.city = String(bp.city).trim()
      if (bp.person_profile_id) {
        await mergePersonProfileIntoSeed(supabase, bp.person_profile_id, seed)
      }
    }
  }

  const hasProfileExtras = Boolean(
    seed.birthdate?.trim() || seed.address?.trim() || seed.city?.trim(),
  )
  if (!hasProfileExtras) {
    const phoneNorm = normalizeBrazilPhoneDigits(patientPhone)
    let bookingQuery = supabase
      .from('booking_requests')
      .select('person_profile_id, patient_name')
      .eq('business_id', ctx.businessId)
      .not('person_profile_id', 'is', null)
      .order('created_at', { ascending: false })
      .limit(30)

    if (patientId) {
      bookingQuery = bookingQuery.eq('business_patient_id', patientId)
    } else if (phoneNorm) {
      bookingQuery = bookingQuery.eq('patient_phone', phoneNorm)
    }

    if (ctx.linkedProfId) {
      bookingQuery = bookingQuery.eq('professional_id', ctx.linkedProfId)
    }

    const { data: bookings } = await bookingQuery
    const match = (bookings ?? []).find(
      (row) =>
        row.person_profile_id &&
        patientNamesMatch(String(row.patient_name ?? ''), patientName),
    )
    if (match?.person_profile_id) {
      await mergePersonProfileIntoSeed(supabase, match.person_profile_id, seed)
    }
  }

  return seed
}

export type PersonalInfoRegistrationPrefill = {
  data: Record<string, string>
  prefilledKeys: PersonalInfoKey[]
}

/** Mescla dados salvos na ficha com o cadastro (só preenche campos vazios). */
export async function buildPersonalInfoPrefill(
  saved: Record<string, unknown>,
  patientPhone: string,
  patientName: string,
  businessPatientId?: string | null,
): Promise<PersonalInfoRegistrationPrefill> {
  const { mergePersonalInfoFields } = await import('@/lib/prontuario/personal-info-seed')
  const savedRecord = Object.fromEntries(
    PERSONAL_INFO_FIELDS.map((f) => [f.key, String(saved[f.key] ?? '')]),
  ) as Record<string, string>
  const seed = await getPersonalInfoRegistrationSeed(
    patientPhone,
    patientName,
    businessPatientId,
  )
  const { merged, prefilledKeys } = mergePersonalInfoFields(savedRecord, seed)
  return { data: merged, prefilledKeys }
}

// ── Save module data (personal_info, custom_form) ────────────────────────────

export async function saveModuleData(
  schemaId: string,
  moduleId: string,
  patientPhone: string,
  patientName: string,
  data: Record<string, unknown>,
  options?: {
    moduleType?: ProntuarioModuleType
    skipCpfSync?: boolean
    patientContext?: EnsureProntuarioOptions
  },
): Promise<{ error?: string } | CpfSyncResult> {
  const ctx = await resolveCallerCtx()
  if (!ctx) return { error: 'Negócio não encontrado.' }

  const { requireBusinessOwnerPlanFeature } = await import('@/lib/plans/plan-gates')
  const gate = await requireBusinessOwnerPlanFeature(ctx.businessId, 'prontuario', 'create')
  if ('error' in gate) return { error: gate.error }

  const result = await ensureProntuario(
    schemaId,
    patientPhone,
    patientName,
    options?.patientContext,
  )
  if (result.error) return { error: result.error }

  const cpfRaw = typeof data.cpf === 'string' ? data.cpf : ''
  if (!options?.skipCpfSync && cpfRaw.trim()) {
    const cpfResult = await syncCpfToBusinessPatient(patientPhone, patientName, cpfRaw)
    if ('conflict' in cpfResult && cpfResult.conflict) return cpfResult
    if ('error' in cpfResult && cpfResult.error) return { error: cpfResult.error }
  }

  const supabase = await createClient()

  if (typeof data.city === 'string') {
    const { normalizePatientCity } = await import('@/lib/patients/normalize-patient-name')
    const { ensureBusinessPatient } = await import('@/lib/patients/business-patient-identity')
    const city = normalizePatientCity(data.city)
    let patientId = options?.patientContext?.businessPatientId?.trim() || null
    if (!patientId) {
      const ensured = await ensureBusinessPatient(
        ctx.businessId,
        patientPhone,
        patientName,
        'manual',
        {
          contactPhoneAvailable: options?.patientContext?.contactPhoneAvailable !== false,
        },
      )
      if (!('error' in ensured)) patientId = ensured.id
    }
    if (patientId) {
      await supabase
        .from('business_patients')
        .update({ city: city || null, updated_at: new Date().toISOString() })
        .eq('id', patientId)
        .eq('business_id', ctx.businessId)
    }
  }

  const { data: existingRow } = await supabase
    .from('prontuario_module_data')
    .select('id, data')
    .eq('prontuario_id', result.id)
    .eq('module_id', moduleId)
    .maybeSingle()

  const previousData = existingRow
    ? decryptModuleData(existingRow.data as Record<string, unknown>)
    : {}

  if (existingRow) {
    await recordModuleDataChange(
      ctx.businessId,
      existingRow.id,
      previousData,
      data,
    )
    const { error } = await supabase
      .from('prontuario_module_data')
      .update({
        data: encryptModuleData(data),
        updated_at: new Date().toISOString(),
      })
      .eq('id', existingRow.id)
    if (error) return { error: 'Erro ao salvar dados.' }
  } else {
    const { error } = await supabase.from('prontuario_module_data').insert({
      prontuario_id: result.id,
      module_id: moduleId,
      data: encryptModuleData(data),
    })
    if (error) return { error: 'Erro ao salvar dados.' }
  }

  return {}
}

// ── Notes ─────────────────────────────────────────────────────────────────────

export async function addNoteEntry(
  schemaId: string,
  moduleId: string,
  patientPhone: string,
  patientName: string,
  content: string,
  bookingId?: string,
  patientContext?: EnsureProntuarioOptions,
): Promise<{ error?: string; note?: NoteEntry }> {
  const trimmed = content.trim()
  if (!trimmed) return { error: 'A anotação não pode estar vazia.' }
  if (trimmed.length > 4000) return { error: 'Anotação muito longa (máximo 4000 caracteres).' }

  const ctx = await resolveCallerCtx()
  if (!ctx) return { error: 'Negócio não encontrado.' }

  const { requireBusinessOwnerPlanFeature } = await import('@/lib/plans/plan-gates')
  const gate = await requireBusinessOwnerPlanFeature(ctx.businessId, 'prontuario', 'create')
  if ('error' in gate) return { error: gate.error }

  const result = await ensureProntuario(
    schemaId,
    patientPhone,
    patientName,
    patientContext,
  )
  if (result.error) return { error: result.error }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const { data, error } = await supabase
    .from('prontuario_note_entries')
    .insert({
      prontuario_id: result.id,
      module_id: moduleId,
      content: encryptText(trimmed),
      created_by: user?.id ?? null,
      booking_id: bookingId ?? null,
    })
    .select('id, module_id, content, created_at, booking_id, has_revisions, amended_at')
    .single()

  if (error) return { error: 'Erro ao salvar anotação.' }
  // Return the plaintext to the client — do not expose the ciphertext
  return { note: { ...(data as NoteEntry), content: trimmed } as NoteEntry }
}

export async function deleteNoteEntry(_noteId: string): Promise<{ error?: string }> {
  return { error: 'Registros clínicos não podem ser excluídos. Use retificação para corrigir.' }
}

// ── Files ─────────────────────────────────────────────────────────────────────

export async function saveProntuarioFile(
  schemaId: string,
  moduleId: string,
  patientPhone: string,
  patientName: string,
  filePath: string,
  fileName: string,
  fileSize: number,
  mimeType: string,
  bookingId?: string,
  patientContext?: EnsureProntuarioOptions,
): Promise<{ error?: string; file?: FileEntry }> {
  const uploadError = validateProntuarioFileUpload(fileName, fileSize, mimeType)
  if (uploadError) return { error: uploadError }

  const result = await ensureProntuario(
    schemaId,
    patientPhone,
    patientName,
    patientContext,
  )
  if (result.error) return { error: result.error }

  const { resolveOperationalCallerCtx } = await import('@/lib/dashboard/caller-scope')
  const ctx = await resolveOperationalCallerCtx()
  if (!ctx || ctx.isSecretariado) return { error: 'Sem permissão.' }
  if (!isSafeProntuarioStoragePath(filePath, ctx.businessId)) {
    return { error: 'Caminho de arquivo inválido.' }
  }

  const supabase = await createClient()
  const { data, error } = await supabase
    .from('prontuario_file_entries')
    .insert({
      prontuario_id: result.id,
      module_id: moduleId,
      file_path: filePath.trim(),
      file_name: fileName,
      file_size: fileSize,
      mime_type: mimeType,
      booking_id: bookingId ?? null,
    })
    .select('id, module_id, file_name, file_path, file_size, mime_type, created_at, booking_id, has_revisions, amended_at')
    .single()

  if (error) return { error: 'Erro ao salvar arquivo.' }
  revalidatePath('/p/dashboard/session')
  revalidatePath('/p/dashboard/patients')
  if (bookingId) {
    revalidatePath(`/p/atendimento/${bookingId}`)
  }
  return { file: data as FileEntry }
}

export async function deleteProntuarioFile(
  fileId: string,
  filePath: string,
  activeBookingId?: string,
): Promise<{ error?: string }> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Sessão expirada. Faça login novamente.' }

  const { resolveOperationalCallerCtx } = await import('@/lib/dashboard/caller-scope')
  const ctx = await resolveOperationalCallerCtx()
  if (!ctx || ctx.isSecretariado) return { error: 'Negócio não encontrado.' }

  const trimmedPath = filePath.trim()
  if (!isSafeProntuarioStoragePath(trimmedPath, ctx.businessId)) {
    return { error: 'Caminho de arquivo inválido.' }
  }

  const { data: fileRow } = await supabase
    .from('prontuario_file_entries')
    .select('id, prontuario_id, file_path, booking_id')
    .eq('id', fileId)
    .maybeSingle()

  if (!fileRow || fileRow.file_path !== trimmedPath) {
    return { error: 'Arquivo não encontrado.' }
  }

  const { data: prontuarioRow } = await supabase
    .from('patient_prontuarios')
    .select('id')
    .eq('id', fileRow.prontuario_id)
    .eq('business_id', ctx.businessId)
    .maybeSingle()

  if (!prontuarioRow) return { error: 'Acesso negado.' }

  const bookingIdToCheck = fileRow.booking_id ?? activeBookingId ?? null
  if (bookingIdToCheck) {
    const { data: booking } = await supabase
      .from('booking_requests')
      .select('session_ended_at')
      .eq('id', bookingIdToCheck)
      .eq('business_id', ctx.businessId)
      .maybeSingle()

    if (!booking) return { error: 'Atendimento não encontrado.' }
    if (booking.session_ended_at) {
      return { error: 'Não é possível excluir arquivos após encerrar o atendimento.' }
    }
  } else {
    return { error: 'Não é possível excluir este arquivo fora de um atendimento em andamento.' }
  }

  const { deleteStorageObject } = await import('@/lib/actions/storage')
  const storageResult = await deleteStorageObject('patient-records', trimmedPath)
  if (storageResult.error) return { error: 'Erro ao remover arquivo do armazenamento.' }

  const { error: deleteError } = await supabase
    .from('prontuario_file_entries')
    .delete()
    .eq('id', fileId)

  if (deleteError) return { error: 'Erro ao excluir registro do arquivo.' }

  revalidatePath('/p/dashboard/session')
  revalidatePath('/p/dashboard/patients')
  if (activeBookingId) {
    revalidatePath(`/p/atendimento/${activeBookingId}`)
  } else if (fileRow.booking_id) {
    revalidatePath(`/p/atendimento/${fileRow.booking_id}`)
  }
  return {}
}

export async function getSignedProntuarioFileUrl(
  filePath: string,
): Promise<{ url?: string; error?: string }> {
  const { resolveSignedProntuarioFileUrl } = await import('@/lib/prontuario/signed-file-url.server')
  const result = await resolveSignedProntuarioFileUrl(filePath)
  if (result.error) return { error: result.error }
  return { url: result.url }
}

// ── Evolução ──────────────────────────────────────────────────────────────────

export async function addEvolucaoEntry(
  schemaId: string,
  moduleId: string,
  patientPhone: string,
  patientName: string,
  content: string,
  sessionDate?: string,
  bookingId?: string,
  patientContext?: EnsureProntuarioOptions,
): Promise<{ error?: string; entry?: EvolucaoEntry }> {
  const trimmed = content.trim()
  if (!trimmed) return { error: 'A evolução não pode estar vazia.' }
  if (trimmed.length > 4000) return { error: 'Evolução muito longa (máximo 4000 caracteres).' }

  const result = await ensureProntuario(
    schemaId,
    patientPhone,
    patientName,
    patientContext,
  )
  if (result.error) return { error: result.error }

  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()

  const { data, error } = await supabase
    .from('prontuario_evolucao_entries')
    .insert({
      prontuario_id: result.id,
      module_id: moduleId,
      content: encryptText(trimmed),
      session_date: sessionDate ?? null,
      booking_id: bookingId ?? null,
      created_by: user?.id ?? null,
    })
    .select('id, module_id, content, session_date, booking_id, created_at, has_revisions, amended_at')
    .single()

  if (error) return { error: 'Erro ao salvar evolução.' }
  // Return the plaintext to the client — do not expose the ciphertext
  return { entry: { ...(data as EvolucaoEntry), content: trimmed } as EvolucaoEntry }
}

export async function deleteEvolucaoEntry(_entryId: string): Promise<{ error?: string }> {
  return { error: 'Registros clínicos não podem ser excluídos. Use retificação para corrigir.' }
}
