import type { ProntuarioSchema } from '@/lib/actions/prontuario'
import {
  isClinicalSchemaKind,
  isLegacyClinicalSchemaKind,
  supportsClinicalPrescription,
} from '@/lib/clinical-documents/types/clinical-schema-config'

/**
 * Verifica se o profissional pode emitir receita (RX) clínica:
 * ao menos uma ficha clínica ativa e permitida na gestão.
 */
export function canUseClinicalPrescriptionFromSchemas(
  schemas: ProntuarioSchema[],
  allowedSchemaIds: string[] | null | undefined,
): boolean {
  const activeClinical = schemas.filter(
    s =>
      s.is_active &&
      isClinicalSchemaKind(s.schema_kind) &&
      !isLegacyClinicalSchemaKind(s.schema_kind) &&
      supportsClinicalPrescription(s.schema_kind),
  )
  if (activeClinical.length === 0) return false
  if (!allowedSchemaIds || allowedSchemaIds.length === 0) return true
  const allowed = new Set(allowedSchemaIds)
  return activeClinical.some(s => allowed.has(s.id))
}
