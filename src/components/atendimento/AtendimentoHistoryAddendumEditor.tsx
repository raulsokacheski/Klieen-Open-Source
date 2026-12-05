'use client'

import { ClinicalFichaEditor } from '@/components/clinical-documents/ClinicalFichaEditor'
import { ClinicalDocumentEditor } from '@/components/clinical-documents/ClinicalDocumentEditor'
import { PsicanaliseFichaEditor } from '@/components/clinical-documents/psicanalise/PsicanaliseFichaEditor'
import type { ClinicalEditorContext } from '@/lib/actions/clinical-editor-context'
import type { ProntuarioSchema } from '@/lib/actions/prontuario'
import type { PatientPrefillInput } from '@/lib/clinical-documents/mappers/patient-prefill'
import type { ClinicalRecordPayload } from '@/lib/clinical-documents/types/clinical-record'
import type { PsicanaliseRecordPayload } from '@/lib/clinical-documents/types/psicanalise-record'
import type { ClinicalSpecialtyContext } from '@/lib/clinical-documents/types/specialty-context'
import { CLINICAL_FICHA_SESSION_LAYOUT } from '@/lib/clinical-documents/build-clinical-ficha-payload'

export type HistoryAddendumEditor =
  | {
      kind: 'ficha'
      parentRecordId: string
      schemaId: string
      specialty: ClinicalSpecialtyContext
      payload: ClinicalRecordPayload | PsicanaliseRecordPayload
      addendumReason: string
      documentIssuerMode: 'professional' | 'clinic'
    }
  | {
      kind: 'prescription'
      parentDocumentId: string
      payload: Record<string, unknown>
      addendumReason: string
      documentIssuerMode: 'professional' | 'clinic'
    }

type AtendimentoHistoryAddendumEditorProps = {
  businessId: string
  businessPatientId: string
  professionalId: string
  editorContext: ClinicalEditorContext
  patient: PatientPrefillInput
  addendumEditor: HistoryAddendumEditor
  allowedSchemas: ProntuarioSchema[]
  onSaved: () => void
}

export function AtendimentoHistoryAddendumEditor({
  businessId,
  businessPatientId,
  professionalId,
  editorContext,
  patient,
  addendumEditor,
  allowedSchemas,
  onSaved,
}: AtendimentoHistoryAddendumEditorProps) {
  if (addendumEditor.kind === 'ficha') {
    if (addendumEditor.specialty === 'psicanalise') {
      return (
        <PsicanaliseFichaEditor
          businessId={businessId}
          businessPatientId={businessPatientId}
          professionalId={professionalId}
          schemaId={addendumEditor.schemaId}
          specialtyContext={addendumEditor.specialty}
          editorContext={editorContext}
          patient={patient}
          initialPayload={addendumEditor.payload as PsicanaliseRecordPayload}
          addendumParentId={addendumEditor.parentRecordId}
          addendumReason={addendumEditor.addendumReason}
          schemaClinicalConfig={
            allowedSchemas.find((s) => s.id === addendumEditor.schemaId)?.clinical_config
          }
          documentIssuerMode={addendumEditor.documentIssuerMode}
          {...CLINICAL_FICHA_SESSION_LAYOUT}
          onSaved={onSaved}
        />
      )
    }
    return (
      <ClinicalFichaEditor
        businessId={businessId}
        businessPatientId={businessPatientId}
        professionalId={professionalId}
        schemaId={addendumEditor.schemaId}
        specialtyContext={addendumEditor.specialty}
        editorContext={editorContext}
        patient={patient}
        initialPayload={addendumEditor.payload as ClinicalRecordPayload}
        addendumParentId={addendumEditor.parentRecordId}
        addendumReason={addendumEditor.addendumReason}
        documentIssuerMode={addendumEditor.documentIssuerMode}
        {...CLINICAL_FICHA_SESSION_LAYOUT}
        onSaved={onSaved}
      />
    )
  }

  return (
    <ClinicalDocumentEditor
      businessId={businessId}
      businessPatientId={businessPatientId}
      professionalId={professionalId}
      documentType="prescription"
      editorContext={editorContext}
      patientName={patient.fullName}
      documentIssuerMode={addendumEditor.documentIssuerMode}
      addendumParentId={addendumEditor.parentDocumentId}
      addendumReason={addendumEditor.addendumReason}
      initialPayload={addendumEditor.payload}
      readOnly={false}
      onSaved={onSaved}
    />
  )
}
