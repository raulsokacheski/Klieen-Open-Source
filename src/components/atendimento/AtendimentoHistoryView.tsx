'use client'

import { forwardRef, useCallback, useEffect, useImperativeHandle, useState } from 'react'
import { Loader2 } from 'lucide-react'
import {
  getPatientClinicalTimeline,
  type ClinicalTimelineEntry,
  type ClinicalTimelineGroup,
} from '@/lib/actions/clinical-timeline'
import { PatientClinicalTimelineCards } from '@/components/clinical-documents/patient-clinical/ClinicalTimelineAccordion'
import { ExternalClinicalArchivePanel } from '@/components/clinical-documents/ExternalClinicalArchivePanel'
import { getClinicalDocument } from '@/lib/actions/clinical-documents'
import {
  getClinicalFichaRecord,
  listAllowedClinicalSchemasForProfessional,
} from '@/lib/actions/clinical-ficha'
import { ClinicalRenderedHtmlViewer } from '@/components/clinical-documents/ClinicalRenderedHtmlViewer'
import PrescriptionPreview from '@/components/clinical-documents/PrescriptionPreview'
import { normalizePrescriptionPayload } from '@/lib/clinical-documents/types/prescription'
import { listExternalClinicalArchives } from '@/lib/actions/external-clinical-archives'
import { AddendumReasonDialog } from '@/components/clinical-documents/AddendumReasonDialog'
import {
  AtendimentoHistoryAddendumEditor,
  type HistoryAddendumEditor,
} from '@/components/atendimento/AtendimentoHistoryAddendumEditor'
import type { ClinicalEditorContext } from '@/lib/actions/clinical-editor-context'
import type { PatientPrefillInput } from '@/lib/clinical-documents/mappers/patient-prefill'
import type { ClinicalRecordPayload } from '@/lib/clinical-documents/types/clinical-record'
import type { PsicanaliseRecordPayload } from '@/lib/clinical-documents/types/psicanalise-record'
import type { ClinicalSpecialtyContext } from '@/lib/clinical-documents/types/specialty-context'
import {
  canEditClinicalDocumentType,
  canEditClinicalFicha,
  resolveClinicalDocumentAccessMode,
} from '@/lib/clinical-documents/clinical-document-access'
import { buildClinicalFichaEditorPayload } from '@/lib/clinical-documents/build-clinical-ficha-payload'
import { buildPsicanaliseFichaEditorPayload } from '@/lib/clinical-documents/build-psicanalise-ficha-payload'
import {
  specialtyFromSchemaKind,
  normalizeClinicalSchemaConfig,
  normalizePsicanaliseSchemaConfig,
} from '@/lib/clinical-documents/types/clinical-schema-config'
import type { ProntuarioSchema } from '@/lib/actions/prontuario'

export type AtendimentoHistoryViewHandle = {
  clearPreview: () => void
}

type AtendimentoHistoryViewProps = {
  businessId: string
  businessPatientId: string
  professionalId: string | null
  editorContext: ClinicalEditorContext | null
  patient: PatientPrefillInput
  isSecretariado?: boolean
  canUseClinicalPrescription?: boolean
  onPreviewChange?: (preview: { title: string } | null) => void
}

type PreviewState = {
  title: string
  html: string
  paperSize?: 'a4' | 'a5'
  kind: 'ficha' | 'document'
  id: string
  parentId: string | null
  finalizedAt: string | null
  documentType?: ClinicalTimelineEntry['documentType']
  schemaId: string
  specialty?: ClinicalSpecialtyContext
  payload: ClinicalRecordPayload | PsicanaliseRecordPayload | Record<string, unknown>
  documentIssuerMode: 'professional' | 'clinic'
  schemaRemoved: boolean
}

export const AtendimentoHistoryView = forwardRef<
  AtendimentoHistoryViewHandle,
  AtendimentoHistoryViewProps
>(function AtendimentoHistoryView(
  {
    businessId,
    businessPatientId,
    professionalId,
    editorContext,
    patient,
    isSecretariado = false,
    canUseClinicalPrescription = false,
    onPreviewChange,
  },
  ref,
) {
  // Adendo após sessão encerrada: ignora readOnly da sessão (não reabre atendimento).
  const accessMode = resolveClinicalDocumentAccessMode(isSecretariado, false)
  const prescriptionAccess = { canUseClinicalPrescription }

  const [groups, setGroups] = useState<ClinicalTimelineGroup[]>([])
  const [allowedSchemas, setAllowedSchemas] = useState<ProntuarioSchema[]>([])
  const [archiveCount, setArchiveCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadingItemId, setLoadingItemId] = useState<string | null>(null)
  const [preview, setPreview] = useState<PreviewState | null>(null)
  const [addendumEditor, setAddendumEditor] = useState<HistoryAddendumEditor | null>(null)
  const [addendumPrompt, setAddendumPrompt] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const clearOverlay = useCallback(() => {
    setPreview(null)
    setAddendumEditor(null)
    setAddendumPrompt(false)
  }, [])

  useImperativeHandle(ref, () => ({
    clearPreview: clearOverlay,
  }))

  useEffect(() => {
    if (addendumEditor) {
      onPreviewChange?.({
        title: addendumEditor.kind === 'ficha' ? 'Adendo — ficha' : 'Adendo — receita',
      })
      return
    }
    onPreviewChange?.(preview ? { title: preview.title } : null)
  }, [preview, addendumEditor, onPreviewChange])

  const reloadTimeline = useCallback(async () => {
    const [timelineResult, archiveResult, schemas] = await Promise.all([
      getPatientClinicalTimeline(businessPatientId),
      listExternalClinicalArchives(businessPatientId),
      professionalId
        ? listAllowedClinicalSchemasForProfessional(professionalId)
        : Promise.resolve([] as ProntuarioSchema[]),
    ])
    if ('error' in timelineResult) {
      setError(timelineResult.error ?? 'Não foi possível carregar o histórico.')
      setGroups([])
    } else {
      setError(null)
      setGroups(timelineResult.groups)
    }
    setArchiveCount('error' in archiveResult ? 0 : archiveResult.items.length)
    setAllowedSchemas(schemas)
  }, [businessPatientId, professionalId])

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    void reloadTimeline().finally(() => {
      if (!cancelled) setLoading(false)
    })
    return () => {
      cancelled = true
    }
  }, [reloadTimeline])

  async function openEntry(entry: ClinicalTimelineEntry) {
    if (!editorContext) {
      setError('Contexto clínico indisponível para visualizar o registro.')
      return
    }
    setLoadingItemId(entry.id)
    setError(null)
    try {
      if (entry.kind === 'ficha') {
        const result = await getClinicalFichaRecord(entry.id)
        if ('error' in result || !result.record) {
          setError(('error' in result && result.error) || 'Ficha não encontrada.')
          return
        }
        const record = result.record
        const schemaId =
          record.schemaId ??
          allowedSchemas.find(
            (s) => specialtyFromSchemaKind(s.schema_kind) === record.specialtyContext,
          )?.id ??
          ''
        const schemaConfig = schemaId
          ? allowedSchemas.find((s) => s.id === schemaId)?.clinical_config
          : null
        const isPsicanalise = record.specialtyContext === 'psicanalise'
        const documentIssuerMode = isPsicanalise
          ? normalizePsicanaliseSchemaConfig(schemaConfig ?? undefined).documentIssuerMode ??
            'professional'
          : normalizeClinicalSchemaConfig(schemaConfig ?? undefined).documentIssuerMode ??
            'professional'
        const payload = isPsicanalise
          ? buildPsicanaliseFichaEditorPayload({
              editorContext,
              patient,
              documentIssuerMode,
              storedPayload: record.payload as Record<string, unknown>,
            })
          : buildClinicalFichaEditorPayload({
              editorContext,
              patient,
              documentIssuerMode,
              schemaClinicalConfig: schemaConfig,
              storedPayload: record.payload as Record<string, unknown>,
            })
        const schemaRemoved = !schemaId
        if (schemaRemoved && !record.renderedHtml?.trim()) {
          setError('Ficha indisponível: modelo removido e sem visualização salva.')
          return
        }
        setPreview({
          title: entry.label,
          html: record.renderedHtml || '<p>Sem pré-visualização disponível.</p>',
          paperSize: (payload as ClinicalRecordPayload).paperSize,
          kind: 'ficha',
          id: record.id,
          parentId: record.parentId ?? null,
          finalizedAt: record.finalizedAt,
          schemaId,
          specialty: record.specialtyContext,
          payload,
          documentIssuerMode,
          schemaRemoved,
        })
        return
      }

      const result = await getClinicalDocument(entry.id)
      if ('error' in result) {
        setError(result.error ?? 'Documento não encontrado.')
        return
      }
      const doc = result.document
      const docHeader = (doc.payload as { header?: { attendingProfessionalName?: string } }).header
      const documentIssuerMode = docHeader?.attendingProfessionalName?.trim()
        ? 'clinic'
        : 'professional'
      const previewTitle =
        entry.documentType === 'prescription' && !entry.parentId
          ? entry.sourceFichaId
            ? 'Receita (ficha)'
            : 'Receita avulsa'
          : entry.label
      setPreview({
        title: previewTitle,
        html: doc.renderedHtml?.trim() ?? '',
        paperSize: (doc.payload as { paperSize?: 'a4' | 'a5' }).paperSize,
        kind: 'document',
        id: doc.id,
        parentId: doc.parentId ?? null,
        finalizedAt: doc.finalizedAt,
        documentType: doc.documentType,
        schemaId: '',
        payload: doc.payload as Record<string, unknown>,
        documentIssuerMode,
        schemaRemoved: false,
      })
    } finally {
      setLoadingItemId(null)
    }
  }

  function handleAddendumSaved() {
    clearOverlay()
    void reloadTimeline()
  }

  function confirmAddendumReason(reason: string) {
    if (!preview) return
    if (preview.kind === 'ficha' && preview.specialty) {
      setAddendumEditor({
        kind: 'ficha',
        parentRecordId: preview.id,
        schemaId: preview.schemaId,
        specialty: preview.specialty,
        payload: preview.payload as ClinicalRecordPayload | PsicanaliseRecordPayload,
        addendumReason: reason,
        documentIssuerMode: preview.documentIssuerMode,
      })
    } else if (preview.kind === 'document' && preview.documentType === 'prescription') {
      setAddendumEditor({
        kind: 'prescription',
        parentDocumentId: preview.id,
        payload: preview.payload as Record<string, unknown>,
        addendumReason: reason,
        documentIssuerMode: preview.documentIssuerMode,
      })
    }
    setAddendumPrompt(false)
    setPreview(null)
  }

  const canCorrectFicha =
    Boolean(preview) &&
    preview!.kind === 'ficha' &&
    Boolean(preview!.finalizedAt) &&
    !preview!.parentId &&
    !preview!.schemaRemoved &&
    Boolean(preview!.schemaId) &&
    canEditClinicalFicha(accessMode) &&
    Boolean(professionalId) &&
    Boolean(editorContext)

  const canCorrectRx =
    Boolean(preview) &&
    preview!.kind === 'document' &&
    preview!.documentType === 'prescription' &&
    Boolean(preview!.finalizedAt) &&
    !preview!.parentId &&
    canEditClinicalDocumentType(accessMode, 'prescription', prescriptionAccess) &&
    Boolean(professionalId) &&
    Boolean(editorContext)

  if (addendumEditor && professionalId && editorContext) {
    return (
      <div className="space-y-4">
        <AtendimentoHistoryAddendumEditor
          businessId={businessId}
          businessPatientId={businessPatientId}
          professionalId={professionalId}
          editorContext={editorContext}
          patient={patient}
          addendumEditor={addendumEditor}
          allowedSchemas={allowedSchemas}
          onSaved={handleAddendumSaved}
        />
      </div>
    )
  }

  if (preview) {
    return (
      <div className="space-y-4">
        {canCorrectFicha || canCorrectRx ? (
          <button
            type="button"
            onClick={() => setAddendumPrompt(true)}
            className="cursor-pointer rounded-xl border border-amber-300/80 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-950"
          >
            Corrigir (adendo)
          </button>
        ) : null}
        {preview.kind === 'document' &&
        preview.documentType === 'prescription' &&
        !preview.html.trim() ? (
          <div className="flex justify-center px-1 pb-8">
            <PrescriptionPreview
              data={normalizePrescriptionPayload(preview.payload as Record<string, unknown>)}
            />
          </div>
        ) : (
          <ClinicalRenderedHtmlViewer
            html={preview.html || '<p>Sem pré-visualização disponível.</p>'}
            paperSize={preview.paperSize}
          />
        )}
        <AddendumReasonDialog
          open={addendumPrompt}
          onCancel={() => setAddendumPrompt(false)}
          onConfirm={confirmAddendumReason}
        />
      </div>
    )
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-on-surface-variant">
        <Loader2 className="h-5 w-5 animate-spin" />
        Carregando histórico…
      </div>
    )
  }

  if (error && groups.length === 0 && archiveCount === 0) {
    return (
      <p
        className="rounded-xl border border-error/30 bg-error-container/40 px-4 py-3 text-sm text-error"
        role="alert"
      >
        {error}
      </p>
    )
  }

  if (groups.length === 0 && archiveCount === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-2 py-16 text-center">
        <p className="text-base font-medium text-on-surface">Nenhum registro anterior</p>
        <p className="max-w-xs text-sm text-on-surface-variant">
          O histórico de atendimentos deste paciente aparecerá aqui.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <ExternalClinicalArchivePanel
        businessId={businessId}
        businessPatientId={businessPatientId}
      />

      {error ? (
        <p
          className="rounded-xl border border-error/30 bg-error-container/40 px-4 py-3 text-sm text-error"
          role="alert"
        >
          {error}
        </p>
      ) : null}

      {groups.length > 0 ? (
        <div className="space-y-3">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-widest text-primary/60">
              KLIEEN
            </p>
            <p className="text-sm font-semibold text-on-surface">Fichas e documentos</p>
          </div>
          <PatientClinicalTimelineCards
            groups={groups}
            loadingItemId={loadingItemId}
            onOpen={(entry) => void openEntry(entry)}
          />
        </div>
      ) : null}
    </div>
  )
})
