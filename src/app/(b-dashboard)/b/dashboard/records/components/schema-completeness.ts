import type { ProntuarioSchema } from '@/lib/actions/prontuario'
import {
  countActiveClinicalSections,
  isClinicalSchemaKind,
} from '@/lib/clinical-documents/types/clinical-schema-config'
import { CLINICAL_RECORD_SECTION_IDS } from '@/lib/clinical-documents/types/clinical-record'

export type CompletenessItem = { label: string; done: boolean }

export function schemaCompleteness(schema: ProntuarioSchema): CompletenessItem[] {
  if (isClinicalSchemaKind(schema.schema_kind)) {
    const config = schema.clinical_config
    if (!config) {
      return [{ label: 'Seções', done: false }]
    }
    const { main, mainTotal } = countActiveClinicalSections(config)
    return [
      {
        label: `${main} de ${mainTotal} seções ativas`,
        done: main > 0,
      },
    ]
  }

  return [{ label: 'Módulo', done: schema.modules.length > 0 }]
}

export function isClinicalProntuarioSchema(schema: ProntuarioSchema): boolean {
  return isClinicalSchemaKind(schema.schema_kind)
}

export function clinicalSchemaSummary(schema: ProntuarioSchema): string {
  if (!isClinicalSchemaKind(schema.schema_kind) || !schema.clinical_config) {
    return 'Ficha de profissionais'
  }
  const { main, mainTotal } = countActiveClinicalSections(schema.clinical_config)
  return `${main} de ${mainTotal} seções ativas`
}

export { CLINICAL_RECORD_SECTION_IDS }
