import 'server-only'

import { createClient } from '@/lib/db-client/server'
import { ensureClinicalSchemaFilesModules } from '@/lib/prontuario/clinical-files-module'
import {
  isClinicalSchemaKind,
  normalizeClinicalSchemaConfig,
  normalizeProntuarioSchemaKind,
} from '@/lib/clinical-documents/types/clinical-schema-config'
import type { ProntuarioSchema, SchemaField, SchemaModule } from '@/lib/actions/prontuario'

type SessionClient = Awaited<ReturnType<typeof createClient>>
type SchemaRow = Record<string, unknown> & { id: string }
type ModuleRow = Record<string, unknown> & { id: string; schema_id: string; sort_order: number; config?: unknown }
type ModulesBySchema = Record<string, SchemaModule[]>

const kindOf = (row: SchemaRow) => normalizeProntuarioSchemaKind(row.schema_kind)

function toModule(row: ModuleRow, fields: SchemaField[]): SchemaModule {
  return { ...row, config: (row.config ?? {}) as Record<string, unknown>, fields } as SchemaModule
}

async function loadModulesBySchema(supabase: SessionClient, schemaIds: string[]): Promise<ModulesBySchema> {
  const { data: modules } = await supabase
    .from('prontuario_schema_modules')
    .select('*')
    .in('schema_id', schemaIds)
    .order('sort_order', { ascending: true })

  const moduleIds = (modules ?? []).map(m => m.id)
  const { data: fields } = moduleIds.length
    ? await supabase
        .from('prontuario_schema_fields')
        .select('*')
        .in('module_id', moduleIds)
        .order('sort_order', { ascending: true })
    : { data: [] }

  const fieldsByModule = (fields ?? []).reduce<Record<string, SchemaField[]>>((acc, f) => {
    if (!acc[f.module_id]) acc[f.module_id] = []
    acc[f.module_id].push(f as SchemaField)
    return acc
  }, {})

  return ((modules ?? []) as ModuleRow[]).reduce<ModulesBySchema>((acc, m) => {
    if (!acc[m.schema_id]) acc[m.schema_id] = []
    acc[m.schema_id].push(toModule(m, fieldsByModule[m.id] ?? []))
    return acc
  }, {})
}

/** Fichas clínicas sem módulo `files` recebem o módulo system (auto-heal) e ele entra no retorno. */
async function healMissingFilesModules(
  supabase: SessionClient,
  schemas: SchemaRow[],
  modulesBySchema: ModulesBySchema,
): Promise<void> {
  const missing = schemas
    .filter(s => isClinicalSchemaKind(kindOf(s)))
    .filter(s => !(modulesBySchema[s.id] ?? []).some(m => m.module_type === 'files'))
    .map(s => s.id)
  if (missing.length === 0) return

  const { inserted } = await ensureClinicalSchemaFilesModules(missing)
  if (inserted === 0) return

  const { data: healed } = await supabase
    .from('prontuario_schema_modules')
    .select('*')
    .in('schema_id', missing)
    .eq('module_type', 'files')

  for (const m of (healed ?? []) as ModuleRow[]) {
    const list = (modulesBySchema[m.schema_id] ??= [])
    if (list.some(existing => existing.id === m.id)) continue
    list.push(toModule(m, []))
    list.sort((a, b) => a.sort_order - b.sort_order)
  }
}

function toSchema(row: SchemaRow, modulesBySchema: ModulesBySchema): ProntuarioSchema {
  const schemaKind = kindOf(row)
  return {
    ...row,
    deleted_at: (row.deleted_at as string | null | undefined) ?? null,
    schema_kind: schemaKind,
    clinical_config: isClinicalSchemaKind(schemaKind)
      ? normalizeClinicalSchemaConfig(row.clinical_config as Record<string, unknown> | null | undefined)
      : null,
    modules: modulesBySchema[row.id] ?? [],
  } as ProntuarioSchema
}

/**
 * Catálogo de fichas (schemas + módulos + campos) de um negócio.
 * Só servidor: `businessId` deve vir do contexto da sessão, nunca do cliente.
 */
export async function loadProntuarioSchemasForBusiness(
  businessId: string,
  options?: { includeDeleted?: boolean },
): Promise<ProntuarioSchema[]> {
  const supabase = await createClient()

  let query = supabase
    .from('prontuario_schemas')
    .select('*')
    .eq('business_id', businessId)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true })
  if (!options?.includeDeleted) query = query.is('deleted_at', null)

  const { data } = await query
  const schemas = (data ?? []) as SchemaRow[]
  if (schemas.length === 0) return []

  const modulesBySchema = await loadModulesBySchema(supabase, schemas.map(s => s.id))
  await healMissingFilesModules(supabase, schemas, modulesBySchema)
  return schemas.map(s => toSchema(s, modulesBySchema))
}
