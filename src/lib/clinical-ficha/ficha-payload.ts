import { parseClinicalPayload } from '@/lib/clinical-documents/render/parse-clinical-payload'
import {
  createEmptyClinicalRecord,
  normalizeClinicalRecordPayload,
  type ClinicalRecordPayload,
} from '@/lib/clinical-documents/types/clinical-record'
import {
  isPsicanaliseSchemaKind,
  type ProntuarioSchemaKind,
} from '@/lib/clinical-documents/types/clinical-schema-config'
import {
  normalizePsicanaliseRecordPayload,
  type PsicanaliseRecordPayload,
} from '@/lib/clinical-documents/types/psicanalise-record'

export function normalizeFichaPayload(payload: Record<string, unknown>): ClinicalRecordPayload {
  return normalizeClinicalRecordPayload(
    parseClinicalPayload(payload, createEmptyClinicalRecord),
  )
}

export function normalizeFichaPayloadForSchema(
  schemaKind: ProntuarioSchemaKind,
  payload: Record<string, unknown>,
): ClinicalRecordPayload | PsicanaliseRecordPayload {
  if (isPsicanaliseSchemaKind(schemaKind)) {
    return normalizePsicanaliseRecordPayload(payload)
  }
  return normalizeFichaPayload(payload)
}
