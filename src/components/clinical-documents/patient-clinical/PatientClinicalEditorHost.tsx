'use client'

import { useState } from 'react'
import { getClinicalDocument } from '@/lib/actions/clinical-documents'
import { getClinicalFichaRecord } from '@/lib/actions/clinical-ficha'
import type { ProntuarioSchema } from '@/lib/actions/prontuario'
import { ClinicalDocumentEditor } from '@/components/clinical-documents/ClinicalDocumentEditor'
import { ClinicalFichaEditor } from '@/components/clinical-documents/ClinicalFichaEditor'
import { PsicanaliseFichaEditor } from '@/components/clinical-documents/psicanalise/PsicanaliseFichaEditor'
import {
  buildClinicalPdfFilenameBase,
  clinicalDocKindFromDocumentType,
} from '@/lib/clinical-documents/pdf/build-pdf-filename'
import { ClinicalAddendumButton } from '@/components/clinical-documents/ClinicalDocumentChrome'
import { ClinicalRenderedHtmlViewer } from '@/components/clinical-documents/ClinicalRenderedHtmlViewer'
import type { ClinicalEditorContext } from '@/lib/actions/clinical-editor-context'
import {
  canEditClinicalDocumentType,
  canEditClinicalFicha,
  type ClinicalDocumentAccessMode,
  type ClinicalDocumentAccessOptions,
} from '@/lib/clinical-documents/clinical-document-access'
import {
  buildClinicalFichaEditorPayload,
  CLINICAL_FICHA_SESSION_LAYOUT,
} from '@/lib/clinical-documents/build-clinical-ficha-payload'
import { buildPsicanaliseFichaEditorPayload } from '@/lib/clinical-documents/build-psicanalise-ficha-payload'
import type { PsicanaliseRecordPayload } from '@/lib/clinical-documents/types/psicanalise-record'
import type { PatientPrefillInput } from '@/lib/clinical-documents/mappers/patient-prefill'
import type { ClinicalRecordPayload } from '@/lib/clinical-documents/types/clinical-record'
import {
  isOpticalResponsibilityDeclaration,
  type DeclarationPayload,
  type DeclarationVariant,
} from '@/lib/clinical-documents/types/declaration'
import type { ClinicalDocumentType, ClinicalSpecialtyContext } from '@/lib/clinical-documents/types/specialty-context'
import { AddendumReasonDialog } from '@/components/clinical-documents/AddendumReasonDialog'

export type ClinicalEditorMode =
  | {
      type: 'new-ficha'
      schemaId: string
      specialty: ClinicalSpecialtyContext
      schemaClinicalConfig: ProntuarioSchema['clinical_config']
      documentIssuerMode: 'professional' | 'clinic'
    }
  | { type: 'new-document'; documentType: ClinicalDocumentType; specialty?: ClinicalSpecialtyContext; declarationVariant?: DeclarationVariant }
  | {
      type: 'open-ficha'
      recordId: string
      schemaId: string
      specialty: ClinicalSpecialtyContext
      payload: ClinicalRecordPayload | PsicanaliseRecordPayload
      renderedHtml: string | null
      finalizedAt: string | null
      parentId: string | null
      schemaRemoved?: boolean
      documentIssuerMode: 'professional' | 'clinic'
      view: 'preview' | 'edit'
    }
  | {
      type: 'addendum-ficha'
      parentRecordId: string
      schemaId: string
      specialty: ClinicalSpecialtyContext
      payload: ClinicalRecordPayload | PsicanaliseRecordPayload
      addendumReason: string
      documentIssuerMode: 'professional' | 'clinic'
    }
  | {
      type: 'open-document'
      documentId: string
      documentType: ClinicalDocumentType
      payload: Record<string, unknown>
      renderedHtml: string | null
      sourceFichaId: string | null
      finalizedAt: string | null
      parentId: string | null
      specialty?: ClinicalSpecialtyContext
      documentIssuerMode?: 'professional' | 'clinic'
      view: 'preview' | 'edit'
    }
  | {
      type: 'addendum-prescription'
      parentDocumentId: string
      payload: Record<string, unknown>
      addendumReason: string
      documentIssuerMode?: 'professional' | 'clinic'
    }

export type PatientClinicalPanelMode = { type: 'list' } | ClinicalEditorMode

const DOC_LABELS = {
  prescription: 'Receita',
  declaration: 'Declaração de Comparecimento',
  receipt: 'Recibo',
} satisfies Record<ClinicalDocumentType, string>

function prescriptionDocumentTitle(sourceFichaId: string | null | undefined): string {
  return sourceFichaId ? 'Receita (ficha)' : 'Receita avulsa'
}

function documentPanelTitle(
  documentType: ClinicalDocumentType,
  sourceFichaId?: string | null,
  payload?: Record<string, unknown>,
): string {
  if (documentType === 'prescription') return prescriptionDocumentTitle(sourceFichaId)
  if (
    documentType === 'declaration' &&
    payload &&
    isOpticalResponsibilityDeclaration(payload as DeclarationPayload)
  ) {
    return 'Termo de declaração de prescrição'
  }
  return DOC_LABELS[documentType]
}

function resolvePrintRootId(
  documentType?: ClinicalDocumentType | 'ficha',
  specialty?: ClinicalSpecialtyContext,
): string {
  switch (documentType) {
    case 'prescription':
      return 'prescription-print-root'
    case 'declaration':
      return 'declaration-print-root'
    case 'receipt':
      return 'receipt-print-root'
    case 'ficha':
      return specialty === 'psicanalise'
        ? 'psicanalise-record-print-root'
        : 'clinical-record-print-root'
    default:
      return 'clinical-doc-print-root'
  }
}

function isPsicanaliseFichaMode(specialty: ClinicalSpecialtyContext): boolean {
  return specialty === 'psicanalise'
}

function PanelHeader({ title, onBack }: { title: string; onBack: () => void }) {
  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        onClick={onBack}
        className="cursor-pointer text-sm font-medium text-primary"
      >
        ← Voltar
      </button>
      <p className="text-sm font-semibold text-on-surface">{title}</p>
    </div>
  )
}

type AddendumPrompt =
  | {
      kind: 'ficha'
      parentRecordId: string
      schemaId: string
      specialty: ClinicalSpecialtyContext
      payload: ClinicalRecordPayload | PsicanaliseRecordPayload
      documentIssuerMode: 'professional' | 'clinic'
    }
  | {
      kind: 'prescription'
      parentDocumentId: string
      payload: Record<string, unknown>
      documentIssuerMode?: 'professional' | 'clinic'
    }

type PatientClinicalEditorHostProps = {
  mode: ClinicalEditorMode
  onSetMode: (mode: ClinicalEditorMode) => void
  onBack: () => void
  businessId: string
  businessPatientId: string
  professionalId: string
  patient: PatientPrefillInput
  editorContext: ClinicalEditorContext
  accessMode: ClinicalDocumentAccessMode
  prescriptionAccess: ClinicalDocumentAccessOptions
  allowedClinicalSchemas: ProntuarioSchema[]
}

/**
 * Modos de edição/visualização de documentos clínicos (ficha, receita,
 * declaração, recibo e seus adendos). Isolado de `PatientConsultationsPanel`
 * (que continua dono da lista/timeline) para manter os arquivos menores.
 */
export function PatientClinicalEditorHost({
  mode,
  onSetMode,
  onBack,
  businessId,
  businessPatientId,
  professionalId,
  patient,
  editorContext,
  accessMode,
  prescriptionAccess,
  allowedClinicalSchemas,
}: PatientClinicalEditorHostProps) {
  const [addendumPrompt, setAddendumPrompt] = useState<AddendumPrompt | null>(null)

  function confirmAddendumReason(reason: string) {
    if (!addendumPrompt) return
    if (addendumPrompt.kind === 'ficha') {
      onSetMode({
        type: 'addendum-ficha',
        parentRecordId: addendumPrompt.parentRecordId,
        schemaId: addendumPrompt.schemaId,
        specialty: addendumPrompt.specialty,
        payload: addendumPrompt.payload,
        addendumReason: reason,
        documentIssuerMode: addendumPrompt.documentIssuerMode,
      })
    } else {
      onSetMode({
        type: 'addendum-prescription',
        parentDocumentId: addendumPrompt.parentDocumentId,
        payload: addendumPrompt.payload,
        addendumReason: reason,
        documentIssuerMode: addendumPrompt.documentIssuerMode,
      })
    }
    setAddendumPrompt(null)
  }

  async function openSavedDocument(
    documentId: string,
    optimistic?: {
      renderedHtml?: string
      payload?: Record<string, unknown>
      finalizedAt?: string | null
      documentType?: ClinicalDocumentType
      sourceFichaId?: string | null
      documentIssuerMode?: 'professional' | 'clinic'
      specialty?: ClinicalSpecialtyContext
    },
  ) {

    // Preview imediato com HTML já capturado no save — evita flash da tela de edição.
    if (optimistic?.renderedHtml?.trim() && optimistic.payload) {
      const documentType =
        optimistic.documentType ??
        (mode.type === 'new-document' || mode.type === 'open-document'
          ? mode.documentType
          : 'prescription')
      const finalizedAt =
        optimistic.finalizedAt ??
        (documentType === 'prescription' ? new Date().toISOString() : null)
      const hasHtml = true
      const rxLocked = documentType === 'prescription' && Boolean(finalizedAt)
      const preferPreview =
        hasHtml && (documentType !== 'prescription' || rxLocked)
      const docHeader = (
        optimistic.payload as { header?: { attendingProfessionalName?: string } }
      ).header
      const documentIssuerMode =
        optimistic.documentIssuerMode ??
        (docHeader?.attendingProfessionalName?.trim() ? 'clinic' : 'professional')


      onSetMode({
        type: 'open-document',
        documentId,
        documentType,
        payload: optimistic.payload,
        renderedHtml: optimistic.renderedHtml,
        sourceFichaId:
          optimistic.sourceFichaId ??
          (mode.type === 'open-document' ? mode.sourceFichaId : null),
        finalizedAt,
        parentId: mode.type === 'open-document' ? mode.parentId : null,
        documentIssuerMode,
        specialty:
          optimistic.specialty ??
          (documentType === 'declaration'
            ? (optimistic.payload as { specialtyContext?: ClinicalSpecialtyContext })
                .specialtyContext ?? 'optometria'
            : mode.type === 'new-document' || mode.type === 'open-document'
              ? mode.specialty
              : undefined),
        view: preferPreview ? 'preview' : 'edit',
      })
      return
    }

    const result = await getClinicalDocument(documentId)
    if ('error' in result && result.error) {
      return
    }
    if (!('document' in result) || !result.document) return
    const doc = result.document
    const docHeader = (doc.payload as { header?: { attendingProfessionalName?: string } }).header
    const documentIssuerMode = docHeader?.attendingProfessionalName?.trim()
      ? 'clinic'
      : 'professional'
    const hasHtml = Boolean(doc.renderedHtml?.trim())
    const rxLocked = doc.documentType === 'prescription' && Boolean(doc.finalizedAt)
    const preferPreview =
      doc.documentType === 'declaration' ||
      (hasHtml && (doc.documentType !== 'prescription' || rxLocked))
    const nextView = preferPreview ? 'preview' : 'edit'


    onSetMode({
      type: 'open-document',
      documentId: doc.id,
      documentType: doc.documentType,
      payload: doc.payload as Record<string, unknown>,
      renderedHtml: doc.renderedHtml,
      sourceFichaId: doc.sourceFichaId,
      finalizedAt: doc.finalizedAt,
      parentId: doc.parentId ?? null,
      documentIssuerMode,
      specialty:
        doc.documentType === 'declaration'
          ? (doc.payload as { specialtyContext?: ClinicalSpecialtyContext }).specialtyContext ??
            'optometria'
          : undefined,
      view: nextView,
    })
  }

  async function openPrescriptionDocument(documentId: string) {
    await openSavedDocument(documentId)
  }

  async function openSavedFicha(
    recordId: string,
    optimistic?: {
      renderedHtml?: string
      payload?: ClinicalRecordPayload | PsicanaliseRecordPayload
      finalizedAt?: string | null
      schemaId?: string
      specialty?: ClinicalSpecialtyContext
      documentIssuerMode?: 'professional' | 'clinic'
    },
  ) {
    if (optimistic?.renderedHtml?.trim() && optimistic.payload && optimistic.specialty) {
      const schemaId =
        optimistic.schemaId ??
        (mode.type === 'new-ficha' || mode.type === 'open-ficha' ? mode.schemaId : '')
      const documentIssuerMode =
        optimistic.documentIssuerMode ??
        (mode.type === 'new-ficha' || mode.type === 'open-ficha'
          ? mode.documentIssuerMode
          : 'professional')
      onSetMode({
        type: 'open-ficha',
        recordId,
        schemaId,
        specialty: optimistic.specialty,
        payload: optimistic.payload,
        renderedHtml: optimistic.renderedHtml,
        finalizedAt: optimistic.finalizedAt ?? new Date().toISOString(),
        parentId: mode.type === 'open-ficha' ? mode.parentId : null,
        documentIssuerMode,
        view: 'preview',
      })
      return
    }

    const result = await getClinicalFichaRecord(recordId)
    if ('error' in result && result.error) return
    if (!('record' in result) || !result.record) return
    const record = result.record
    const hasHtml = Boolean(record.renderedHtml?.trim())
    const schemaId =
      record.schemaId ??
      (mode.type === 'new-ficha' || mode.type === 'open-ficha' ? mode.schemaId : '') ??
      ''
    const documentIssuerMode =
      mode.type === 'new-ficha' || mode.type === 'open-ficha'
        ? mode.documentIssuerMode
        : 'professional'
    onSetMode({
      type: 'open-ficha',
      recordId: record.id,
      schemaId: schemaId || '',
      specialty: record.specialtyContext,
      payload: record.payload as ClinicalRecordPayload | PsicanaliseRecordPayload,
      renderedHtml: record.renderedHtml,
      finalizedAt: record.finalizedAt,
      parentId: record.parentId ?? null,
      documentIssuerMode,
      view: record.finalizedAt && hasHtml ? 'preview' : 'edit',
    })
  }

  if (mode.type === 'addendum-ficha') {
    const psy = isPsicanaliseFichaMode(mode.specialty)
    return (
      <div className="space-y-3">
        <PanelHeader onBack={onBack} title="Adendo — ficha clínica" />
        <div className="px-4 py-4 sm:px-5">
          {psy ? (
            <PsicanaliseFichaEditor
              businessId={businessId}
              businessPatientId={businessPatientId}
              professionalId={professionalId}
              schemaId={mode.schemaId}
              specialtyContext={mode.specialty}
              editorContext={editorContext}
              patient={patient}
              initialPayload={mode.payload as PsicanaliseRecordPayload}
              addendumParentId={mode.parentRecordId}
              addendumReason={mode.addendumReason}
              schemaClinicalConfig={
                allowedClinicalSchemas.find(s => s.id === mode.schemaId)?.clinical_config
              }
              documentIssuerMode={mode.documentIssuerMode}
              {...CLINICAL_FICHA_SESSION_LAYOUT}
              onSaved={onBack}
            />
          ) : (
            <ClinicalFichaEditor
              businessId={businessId}
              businessPatientId={businessPatientId}
              professionalId={professionalId}
              schemaId={mode.schemaId}
              specialtyContext={mode.specialty}
              editorContext={editorContext}
              patient={patient}
              initialPayload={mode.payload as ClinicalRecordPayload}
              addendumParentId={mode.parentRecordId}
              addendumReason={mode.addendumReason}
              documentIssuerMode={mode.documentIssuerMode}
              {...CLINICAL_FICHA_SESSION_LAYOUT}
              onSaved={onBack}
            />
          )}
        </div>
      </div>
    )
  }

  if (mode.type === 'addendum-prescription') {
    return (
      <div className="space-y-3">
        <PanelHeader onBack={onBack} title="Adendo — receita" />
        <ClinicalDocumentEditor
          businessId={businessId}
          businessPatientId={businessPatientId}
          professionalId={professionalId}
          documentType="prescription"
          editorContext={editorContext}
          patientName={patient.fullName}
          patientCpf={patient.cpf}
          documentIssuerMode={mode.documentIssuerMode}
          addendumParentId={mode.parentDocumentId}
          addendumReason={mode.addendumReason}
          initialPayload={mode.payload}
          readOnly={false}
          onSaved={onBack}
        />
      </div>
    )
  }

  if (mode.type === 'new-ficha') {
    const psy = isPsicanaliseFichaMode(mode.specialty)
    const fichaWorkspaceChrome = {
      title: 'Nova ficha clínica',
      onBack,
    }
    return (
      <div className="px-4 py-3 sm:px-5">
          {psy ? (
            <PsicanaliseFichaEditor
              businessId={businessId}
              businessPatientId={businessPatientId}
              professionalId={professionalId}
              schemaId={mode.schemaId}
              specialtyContext={mode.specialty}
              editorContext={editorContext}
              patient={patient}
              initialPayload={buildPsicanaliseFichaEditorPayload({
                editorContext,
                patient,
                documentIssuerMode: mode.documentIssuerMode,
                schemaClinicalConfig: mode.schemaClinicalConfig,
              })}
              schemaClinicalConfig={mode.schemaClinicalConfig}
              documentIssuerMode={mode.documentIssuerMode}
              {...CLINICAL_FICHA_SESSION_LAYOUT}
              hideCompactExportToolbar
              hideDocumentActions
              workspaceChrome={fichaWorkspaceChrome}
              onSaved={(id, meta) =>
                void openSavedFicha(id, {
                  renderedHtml: meta?.renderedHtml,
                  payload: meta?.payload,
                  finalizedAt: meta?.finalizedAt,
                  schemaId: mode.schemaId,
                  specialty: mode.specialty,
                  documentIssuerMode: mode.documentIssuerMode,
                })
              }
            />
          ) : (
            <ClinicalFichaEditor
              businessId={businessId}
              businessPatientId={businessPatientId}
              professionalId={professionalId}
              schemaId={mode.schemaId}
              specialtyContext={mode.specialty}
              editorContext={editorContext}
              patient={patient}
              initialPayload={buildClinicalFichaEditorPayload({
                editorContext,
                patient,
                documentIssuerMode: mode.documentIssuerMode,
                schemaClinicalConfig: mode.schemaClinicalConfig,
              })}
              schemaClinicalConfig={mode.schemaClinicalConfig}
              documentIssuerMode={mode.documentIssuerMode}
              {...CLINICAL_FICHA_SESSION_LAYOUT}
              hideCompactExportToolbar
              hideDocumentActions
              workspaceChrome={fichaWorkspaceChrome}
              onSaved={(id, meta) =>
                void openSavedFicha(id, {
                  renderedHtml: meta?.renderedHtml,
                  payload: meta?.payload,
                  finalizedAt: meta?.finalizedAt,
                  schemaId: mode.schemaId,
                  specialty: mode.specialty,
                  documentIssuerMode: mode.documentIssuerMode,
                })
              }
              onPrescriptionCreated={(documentId) => void openPrescriptionDocument(documentId)}
            />
          )}
      </div>
    )
  }

  if (mode.type === 'new-document') {
    const isTermo =
      mode.documentType === 'declaration' &&
      mode.declarationVariant === 'optical_responsibility'
    const title =
      mode.documentType === 'prescription'
        ? 'Nova receita avulsa'
        : isTermo
          ? 'Novo termo de declaração de prescrição'
          : `Novo ${DOC_LABELS[mode.documentType].toLowerCase()}`
    return (
      <ClinicalDocumentEditor
        businessId={businessId}
        businessPatientId={businessPatientId}
        professionalId={professionalId}
        documentType={mode.documentType}
        editorContext={editorContext}
        patientName={patient.fullName}
        patientCpf={patient.cpf}
        specialtyContext={mode.specialty}
        bookingId={null}
        sourceFichaId={null}
        declarationVariant={mode.declarationVariant}
        onSaved={(id, meta) => {
          void openSavedDocument(id, {
            renderedHtml: meta?.renderedHtml,
            payload: meta?.payload,
            finalizedAt: meta?.finalizedAt,
            documentType: mode.documentType,
            specialty: mode.specialty,
          })
        }}
        workspaceChrome={{ title, onBack }}
      />
    )
  }

  if (mode.type === 'open-ficha') {
    const fichaLocked = Boolean(mode.finalizedAt)
    const hasHtml = Boolean(mode.renderedHtml?.trim())
    const showHtmlPreview =
      mode.schemaRemoved
        ? hasHtml
        : fichaLocked && mode.view === 'preview' && hasHtml
    const canAddFichaAddendum =
      fichaLocked &&
      canEditClinicalFicha(accessMode) &&
      !mode.schemaRemoved &&
      Boolean(mode.schemaId) &&
      !mode.parentId
    const fichaTitle =
      mode.schemaRemoved
        ? `${mode.payload.header.professionalName ? 'Ficha clínica' : `Ficha ${mode.specialty}`} · modelo removido`
        : `Ficha ${mode.specialty}`

    if (showHtmlPreview) {
      return (
        <div>
          <ClinicalRenderedHtmlViewer
            html={mode.renderedHtml!}
            printRootId={resolvePrintRootId('ficha', mode.specialty)}
            paperSize={mode.payload.paperSize}
            title={fichaTitle}
            statusLabel={fichaLocked ? 'Finalizada' : null}
            onBack={onBack}
            headerActions={
              canAddFichaAddendum ? (
                <ClinicalAddendumButton
                  onClick={() =>
                    setAddendumPrompt({
                      kind: 'ficha',
                      parentRecordId: mode.recordId,
                      schemaId: mode.schemaId,
                      specialty: mode.specialty,
                      payload: mode.payload,
                      documentIssuerMode: mode.documentIssuerMode,
                    })
                  }
                />
              ) : null
            }
            storedExport={{
              source: 'ficha',
              id: mode.recordId,
              filenameBase: buildClinicalPdfFilenameBase({
                patientName: mode.payload.patient.fullName || patient.fullName,
                docKind: 'ficha',
                date: mode.payload.footer.date,
              }),
            }}
          />
          <AddendumReasonDialog
            open={Boolean(addendumPrompt)}
            onCancel={() => setAddendumPrompt(null)}
            onConfirm={confirmAddendumReason}
          />
        </div>
      )
    }

    return (
      <div className="space-y-3 px-4 py-3 sm:px-5">
        {canAddFichaAddendum && isPsicanaliseFichaMode(mode.specialty) ? (
          <ClinicalAddendumButton
            onClick={() =>
              setAddendumPrompt({
                kind: 'ficha',
                parentRecordId: mode.recordId,
                schemaId: mode.schemaId,
                specialty: mode.specialty,
                payload: mode.payload,
                documentIssuerMode: mode.documentIssuerMode,
              })
            }
          />
        ) : null}
        {mode.schemaId ? (
          isPsicanaliseFichaMode(mode.specialty) ? (
            <PsicanaliseFichaEditor
              businessId={businessId}
              businessPatientId={businessPatientId}
              professionalId={professionalId}
              schemaId={mode.schemaId}
              specialtyContext={mode.specialty}
              editorContext={editorContext}
              patient={patient}
              initialRecordId={mode.recordId}
              initialPayload={mode.payload as PsicanaliseRecordPayload}
              initialFinalizedAt={mode.finalizedAt}
              schemaClinicalConfig={
                allowedClinicalSchemas.find(s => s.id === mode.schemaId)?.clinical_config
              }
              documentIssuerMode={mode.documentIssuerMode}
              {...CLINICAL_FICHA_SESSION_LAYOUT}
              hideCompactExportToolbar
              hideDocumentActions
              workspaceChrome={{ title: fichaTitle, onBack }}
              readOnly={!canEditClinicalFicha(accessMode) || fichaLocked}
              onSaved={(id, meta) =>
                void openSavedFicha(id, {
                  renderedHtml: meta?.renderedHtml,
                  payload: meta?.payload,
                  finalizedAt: meta?.finalizedAt,
                  schemaId: mode.schemaId,
                  specialty: mode.specialty,
                  documentIssuerMode: mode.documentIssuerMode,
                })
              }
            />
          ) : (
            <ClinicalFichaEditor
              businessId={businessId}
              businessPatientId={businessPatientId}
              professionalId={professionalId}
              schemaId={mode.schemaId}
              specialtyContext={mode.specialty}
              editorContext={editorContext}
              patient={patient}
              initialRecordId={mode.recordId}
              initialPayload={mode.payload as ClinicalRecordPayload}
              initialFinalizedAt={mode.finalizedAt}
              documentIssuerMode={mode.documentIssuerMode}
              {...CLINICAL_FICHA_SESSION_LAYOUT}
              hideCompactExportToolbar
              hideDocumentActions
              workspaceChrome={{ title: fichaTitle, onBack }}
              allowAddendum={canAddFichaAddendum}
              addendumRootId={mode.recordId}
              readOnly={!canEditClinicalFicha(accessMode) || fichaLocked}
              onSaved={(id, meta) =>
                void openSavedFicha(id, {
                  renderedHtml: meta?.renderedHtml,
                  payload: meta?.payload,
                  finalizedAt: meta?.finalizedAt,
                  schemaId: mode.schemaId,
                  specialty: mode.specialty,
                  documentIssuerMode: mode.documentIssuerMode,
                })
              }
              onPrescriptionCreated={(documentId) => void openPrescriptionDocument(documentId)}
            />
          )
        ) : null}
        <AddendumReasonDialog
          open={Boolean(addendumPrompt)}
          onCancel={() => setAddendumPrompt(null)}
          onConfirm={confirmAddendumReason}
        />
      </div>
    )
  }

  // mode.type === 'open-document'
  const rxLocked = mode.documentType === 'prescription' && Boolean(mode.finalizedAt)
  const hasHtml = Boolean(mode.renderedHtml?.trim())
  const canShowStoredPreview =
    hasHtml && (mode.documentType !== 'prescription' || rxLocked)
  const showHtmlPreview = mode.view === 'preview' && canShowStoredPreview
  const canAddRxAddendum =
    rxLocked &&
    canEditClinicalDocumentType(accessMode, 'prescription', prescriptionAccess) &&
    !mode.parentId
  const previewTitle = documentPanelTitle(
    mode.documentType,
    mode.sourceFichaId,
    mode.payload,
  )


  if (showHtmlPreview) {
    return (
      <div>
        <ClinicalRenderedHtmlViewer
          html={mode.renderedHtml!}
          printRootId={resolvePrintRootId(mode.documentType)}
          paperSize={
            (mode.payload.paperSize as 'a4' | 'a5' | undefined) ?? editorContext.defaultPaperSize
          }
          title={previewTitle}
          statusLabel={rxLocked ? 'Finalizada' : null}
          onBack={onBack}
          headerActions={
            canAddRxAddendum ? (
              <ClinicalAddendumButton
                onClick={() =>
                  setAddendumPrompt({
                    kind: 'prescription',
                    parentDocumentId: mode.documentId,
                    payload: mode.payload,
                    documentIssuerMode: mode.documentIssuerMode,
                  })
                }
              />
            ) : null
          }
          storedExport={{
            source: 'document',
            id: mode.documentId,
            documentType: mode.documentType,
            filenameBase: buildClinicalPdfFilenameBase({
              patientName:
                mode.documentType === 'receipt'
                  ? String((mode.payload as { payerName?: string }).payerName ?? '') ||
                    patient.fullName
                  : String(
                      (mode.payload as { patient?: { fullName?: string } }).patient
                        ?.fullName ?? '',
                    ) || patient.fullName,
              docKind: clinicalDocKindFromDocumentType(mode.documentType, mode.payload),
              date: String((mode.payload as { footer?: { date?: string } }).footer?.date ?? ''),
            }),
          }}
        />
        <AddendumReasonDialog
          open={Boolean(addendumPrompt)}
          onCancel={() => setAddendumPrompt(null)}
          onConfirm={confirmAddendumReason}
        />
      </div>
    )
  }

  return (
    <div>
      <ClinicalDocumentEditor
        businessId={businessId}
        businessPatientId={businessPatientId}
        professionalId={professionalId}
        documentType={mode.documentType}
        editorContext={editorContext}
        patientName={patient.fullName}
        patientCpf={patient.cpf}
        specialtyContext={mode.specialty}
        sourceFichaId={mode.sourceFichaId}
        initialDocumentId={mode.documentId}
        initialPayload={mode.payload}
        initialFinalizedAt={mode.finalizedAt}
        documentIssuerMode={mode.documentIssuerMode}
        readOnly={
          !canEditClinicalDocumentType(accessMode, mode.documentType, prescriptionAccess) ||
          (mode.documentType === 'prescription' && Boolean(mode.finalizedAt)) ||
          mode.documentType === 'declaration'
        }
        rxFieldsLocked={
          mode.documentType === 'prescription' && Boolean(mode.sourceFichaId)
        }
        bookingId={null}
        declarationVariant={
          mode.documentType === 'declaration' &&
          isOpticalResponsibilityDeclaration(mode.payload as DeclarationPayload)
            ? 'optical_responsibility'
            : 'attendance'
        }
        allowAddendum={canAddRxAddendum}
        addendumRootId={mode.documentId}
        initialParentId={mode.parentId}
        onSaved={(id, meta) => {
          void openSavedDocument(id, {
            renderedHtml: meta?.renderedHtml,
            payload: meta?.payload,
            finalizedAt: meta?.finalizedAt,
            documentType: mode.documentType,
            sourceFichaId: mode.sourceFichaId,
            documentIssuerMode: mode.documentIssuerMode,
            specialty: mode.specialty,
          })
        }}
        workspaceChrome={{
          title: previewTitle,
          onBack,
        }}
      />
    </div>
  )
}

