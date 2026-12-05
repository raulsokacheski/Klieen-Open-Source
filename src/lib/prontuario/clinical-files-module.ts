import { createAdminClient } from '@/lib/db-client/admin'
import { isClinicalSchemaKind, normalizeProntuarioSchemaKind } from '@/lib/clinical-documents/types/clinical-schema-config'

export const CLINICAL_FILES_MODULE_TITLE = 'Arquivos'
export const CLINICAL_FILES_MODULE_SORT_ORDER = 900

/** Insere o módulo system `files` em fichas clínicas que ainda não o têm. */
export async function ensureClinicalSchemaFilesModules(
  schemaIds: string[],
): Promise<{ inserted: number }> {
  const uniqueIds = [...new Set(schemaIds.filter(Boolean))]
  if (uniqueIds.length === 0) return { inserted: 0 }

  const admin = createAdminClient()
  const { data: schemas } = await admin
    .from('prontuario_schemas')
    .select('id, schema_kind')
    .in('id', uniqueIds)
    .is('deleted_at', null)

  const clinicalIds = (schemas ?? [])
    .filter(row =>
      isClinicalSchemaKind(
        normalizeProntuarioSchemaKind((row as { schema_kind?: unknown }).schema_kind),
      ),
    )
    .map(row => row.id)

  if (clinicalIds.length === 0) return { inserted: 0 }

  const { data: existing } = await admin
    .from('prontuario_schema_modules')
    .select('schema_id')
    .in('schema_id', clinicalIds)
    .eq('module_type', 'files')

  const already = new Set((existing ?? []).map(row => row.schema_id))
  const missing = clinicalIds.filter(id => !already.has(id))
  if (missing.length === 0) return { inserted: 0 }

  const { error } = await admin.from('prontuario_schema_modules').insert(
    missing.map(schemaId => ({
      schema_id: schemaId,
      module_type: 'files' as const,
      title: CLINICAL_FILES_MODULE_TITLE,
      sort_order: CLINICAL_FILES_MODULE_SORT_ORDER,
      config: {},
    })),
  )

  if (error) {
    console.error('[ensureClinicalSchemaFilesModules]', error.message)
    return { inserted: 0 }
  }

  return { inserted: missing.length }
}
