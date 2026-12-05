import type { ClinicalEditorContext } from '@/lib/actions/clinical-editor-context'
import type { DocumentIssuerMode } from '@/lib/clinical-documents/mappers/document-header-resolver'
import {
  applyClinicalRecordEditorPrefill,
  applyPatientToClinicalRecord,
} from '@/lib/clinical-documents/mappers/patient-prefill'
import { parseClinicalPayload } from '@/lib/clinical-documents/render/parse-clinical-payload'
import {
  applyClinicalSchemaConfig,
  type ClinicalSchemaConfig,
} from '@/lib/clinical-documents/types/clinical-schema-config'
import {
  createEmptyClinicalRecord,
  normalizeClinicalRecordPayload,
  type ClinicalRecordPayload,
} from '@/lib/clinical-documents/types/clinical-record'

type BuildClinicalFichaEditorPayloadInput = {
  editorContext: ClinicalEditorContext
  patient: {
    fullName: string
    birthDate?: string | null
    phone?: string | null
    occupation?: string | null
    cpf?: string | null
  }
  documentIssuerMode: DocumentIssuerMode
  schemaClinicalConfig?: ClinicalSchemaConfig | null
  storedPayload?: Record<string, unknown> | null
}

/** Monta payload inicial da ficha com cabeçalho/logo do cadastro (igual ao atendimento). */
export function buildClinicalFichaEditorPayload({
  editorContext,
  patient,
  documentIssuerMode,
  schemaClinicalConfig,
  storedPayload,
}: BuildClinicalFichaEditorPayloadInput): ClinicalRecordPayload {
  if (storedPayload) {
    const parsed = normalizeClinicalRecordPayload(
      parseClinicalPayload(storedPayload, createEmptyClinicalRecord),
    )
    return applyClinicalRecordEditorPrefill(parsed, editorContext, documentIssuerMode)
  }

  let base = normalizeClinicalRecordPayload(createEmptyClinicalRecord())
  base = applyClinicalRecordEditorPrefill(base, editorContext, documentIssuerMode)
  base = applyPatientToClinicalRecord(base, patient)
  if (schemaClinicalConfig) {
    base = applyClinicalSchemaConfig(base, schemaClinicalConfig)
  }
  return base
}

/** Props compartilhadas entre atendimento e hub do paciente. */
export const CLINICAL_FICHA_SESSION_LAYOUT = {
  sectionsLocked: true,
  toggleablePreview: true,
  hideCadastroSections: true,
  /** Toolbar compacta (formato + Baixar PDF); sem botões no rodapé do form. */
  compactChrome: true,
} as const
