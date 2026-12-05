import type { ClinicalEditorContext } from '@/lib/actions/clinical-editor-context'
import type { DocumentIssuerMode } from '@/lib/clinical-documents/mappers/document-header-resolver'
import { formatPhoneMask } from '@/lib/clinical-documents/format/prescription-format'
import {
  applyHeaderAndPaper,
  applyPatientName,
  resolveClinicalRecordLogoUrl,
} from '@/lib/clinical-documents/mappers/patient-prefill'
import { resolveDocumentHeader } from '@/lib/clinical-documents/mappers/document-header-resolver'
import {
  createEmptyPsicanaliseRecord,
  normalizePsicanaliseRecordPayload,
  type PsicanaliseRecordPayload,
} from '@/lib/clinical-documents/types/psicanalise-record'
import {
  applyPsicanaliseSchemaConfig,
  normalizePsicanaliseSchemaConfig,
  type PsicanaliseSchemaConfig,
} from '@/lib/clinical-documents/types/clinical-schema-config'

type BuildPsicanaliseFichaEditorPayloadInput = {
  editorContext: ClinicalEditorContext
  patient: {
    fullName: string
    birthDate?: string | null
    phone?: string | null
    occupation?: string | null
  }
  documentIssuerMode: DocumentIssuerMode
  schemaClinicalConfig?: PsicanaliseSchemaConfig | Record<string, unknown> | null
  storedPayload?: Record<string, unknown> | null
}

function applyPatientToPsicanaliseRecord(
  payload: PsicanaliseRecordPayload,
  patient: BuildPsicanaliseFichaEditorPayloadInput['patient'],
): PsicanaliseRecordPayload {
  return {
    ...payload,
    patient: {
      ...payload.patient,
      fullName: patient.fullName.trim(),
      birthDate: patient.birthDate?.slice(0, 10) ?? payload.patient.birthDate,
      phone: formatPhoneMask(
        patient.phone?.trim() ?? payload.patient.phone ?? "",
      ),
      occupation: patient.occupation?.trim() ?? payload.patient.occupation,
    },
  }
}

function applyPsicanaliseRecordEditorPrefill(
  payload: PsicanaliseRecordPayload,
  editor: ClinicalEditorContext,
  documentIssuerMode: DocumentIssuerMode,
): PsicanaliseRecordPayload {
  const clinicCity = editor.clinicCity?.trim() ?? ''
  const header = resolveDocumentHeader(
    documentIssuerMode,
    editor.professionalHeader,
    editor.clinicHeader,
  )
  const logoUrl =
    documentIssuerMode === 'clinic'
      ? editor.clinicHeader.logoUrl.trim()
      : resolveClinicalRecordLogoUrl(editor)

  const withHeader = applyHeaderAndPaper(
    payload,
    { ...header, logoUrl: logoUrl || header.logoUrl },
    editor.defaultPaperSize,
  )

  return {
    ...withHeader,
    footer: {
      ...withHeader.footer,
      city: clinicCity || withHeader.footer.city,
    },
  }
}

export function buildPsicanaliseFichaEditorPayload({
  editorContext,
  patient,
  documentIssuerMode,
  schemaClinicalConfig,
  storedPayload,
}: BuildPsicanaliseFichaEditorPayloadInput): PsicanaliseRecordPayload {
  if (storedPayload) {
    const parsed = normalizePsicanaliseRecordPayload(storedPayload)
    return applyPsicanaliseRecordEditorPrefill(parsed, editorContext, documentIssuerMode)
  }

  let base = createEmptyPsicanaliseRecord()
  base = applyPsicanaliseRecordEditorPrefill(base, editorContext, documentIssuerMode)
  base = applyPatientToPsicanaliseRecord(base, patient)
  if (schemaClinicalConfig) {
    base = applyPsicanaliseSchemaConfig(
      base,
      normalizePsicanaliseSchemaConfig(schemaClinicalConfig),
    )
  }
  return base
}

export { applyPatientName }
