'use client'

import { useCallback, useEffect, useRef, useState, useTransition } from 'react'
import { ArrowLeft, Loader2, ScrollText } from 'lucide-react'
import { PsicanaliseFichaDualPane } from '@/components/clinical-documents/psicanalise/PsicanaliseFichaDualPane'
import { useClinicalDocumentExport } from '@/components/clinical-documents/hooks/use-clinical-document-export'
import type { ClinicalEditorContext } from '@/lib/actions/clinical-editor-context'
import {
  createDeclarationFromFicha,
  createClinicalFichaAddendum,
  finalizeClinicalFichaRecord,
  saveClinicalFichaRecord,
} from '@/lib/actions/clinical-ficha'
import { buildClinicalPdfFilenameBase } from '@/lib/clinical-documents/pdf/build-pdf-filename'
import { captureClinicalPrintHtml } from '@/lib/clinical-documents/pdf/build-print-html-client'
import { invalidateClinicalFichaSessionCache } from '@/lib/clinical-documents/clinical-ficha-session-cache'
import { useRegisterClinicalAutosaveFlush } from '@/components/clinical-documents/hooks/use-register-clinical-autosave-flush'
import type { DocumentIssuerMode } from '@/lib/clinical-documents/mappers/document-header-resolver'
import {
  applyPsicanaliseSchemaConfig,
  normalizePsicanaliseSchemaConfig,
  type PsicanaliseSchemaConfig,
} from '@/lib/clinical-documents/types/clinical-schema-config'
import {
  createEmptyPsicanaliseRecord,
  type PsicanaliseRecordPayload,
} from '@/lib/clinical-documents/types/psicanalise-record'
import type { ClinicalSpecialtyContext } from '@/lib/clinical-documents/types/specialty-context'
import type { PaperSize } from '@/lib/clinical-documents/types/prescription'
import { FinalizeClinicalDocumentDialog } from '@/components/clinical-documents/FinalizeClinicalDocumentDialog'

type PsicanaliseFichaEditorProps = {
  businessId: string
  businessPatientId: string | null
  professionalId: string
  schemaId: string
  bookingId?: string | null
  specialtyContext: ClinicalSpecialtyContext
  editorContext: ClinicalEditorContext
  patient: {
    fullName: string
    birthDate?: string | null
    phone?: string | null
    occupation?: string | null
  }
  initialRecordId?: string | null
  initialPayload?: PsicanaliseRecordPayload | null
  initialFinalizedAt?: string | null
  addendumParentId?: string | null
  addendumReason?: string
  schemaClinicalConfig?: PsicanaliseSchemaConfig | Record<string, unknown> | null
  documentIssuerMode?: DocumentIssuerMode
  sectionsLocked?: boolean
  readOnly?: boolean
  hidePreview?: boolean
  toggleablePreview?: boolean
  /** Toolbar compacta (formato + Baixar PDF); sem botões no rodapé. */
  compactChrome?: boolean
  /** Oculta Baixar/Imprimir na edição; export fica no preview pós-finalizar. */
  hideCompactExportToolbar?: boolean
  /**
   * Cabeçalho do workspace do paciente: Voltar + título + Finalizar na mesma faixa.
   */
  workspaceChrome?: {
    title: string
    onBack: () => void
  } | null
  hideDocumentActions?: boolean
  enableAutosave?: boolean
  onAutosaveStatus?: (status: 'saving' | 'saved' | 'error') => void
  onPayloadChange?: (payload: PsicanaliseRecordPayload) => void
  onSaved?: (
    id: string,
    meta?: {
      renderedHtml?: string
      payload?: PsicanaliseRecordPayload
      finalizedAt?: string | null
    },
  ) => void
  onDeclarationCreated?: (documentId: string, specialty: ClinicalSpecialtyContext) => void
}

export function PsicanaliseFichaEditor({
  businessId,
  businessPatientId,
  professionalId,
  schemaId,
  bookingId,
  specialtyContext,
  editorContext,
  patient,
  initialRecordId,
  initialPayload,
  initialFinalizedAt = null,
  addendumParentId = null,
  addendumReason = '',
  schemaClinicalConfig,
  documentIssuerMode = 'professional',
  sectionsLocked = false,
  readOnly = false,
  hidePreview = false,
  toggleablePreview = false,
  compactChrome = false,
  hideCompactExportToolbar = false,
  workspaceChrome = null,
  hideDocumentActions = false,
  enableAutosave = false,
  onAutosaveStatus,
  onPayloadChange,
  onSaved,
  onDeclarationCreated,
}: PsicanaliseFichaEditorProps) {
  const isAddendumMode = Boolean(addendumParentId)
  const [recordId, setRecordId] = useState(initialRecordId ?? null)
  const [finalizedAt, setFinalizedAt] = useState<string | null>(initialFinalizedAt)
  const isLocked = (readOnly || Boolean(finalizedAt)) && !isAddendumMode
  const recordIdRef = useRef(recordId)
  useEffect(() => {
    recordIdRef.current = recordId
  }, [recordId])

  const [payload, setPayload] = useState<PsicanaliseRecordPayload>(() => {
    if (initialPayload) return initialPayload
    let base = createEmptyPsicanaliseRecord()
    if (schemaClinicalConfig) {
      base = applyPsicanaliseSchemaConfig(
        base,
        normalizePsicanaliseSchemaConfig(schemaClinicalConfig),
      )
    }
    return base
  })
  const [actionError, setActionError] = useState<string | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [showFinalizeDialog, setShowFinalizeDialog] = useState(false)
  const [isPending, startTransition] = useTransition()
  const { handlePrint, handleExportPdf, isExporting, isPrinting, exportError } =
    useClinicalDocumentExport()

  const persistRecord = useCallback(
    async (
      data: PsicanaliseRecordPayload,
      options?: { printTimeoutMs?: number; skipOnSaved?: boolean; skipDerivedDocs?: boolean },
    ): Promise<{
      error?: string
      id?: string
      createdPrescription?: boolean
      createdTerm?: boolean
      createdDeclaration?: boolean
    }> => {
      const rootId = 'psicanalise-record-print-root'
      const printTimeoutMs = options?.printTimeoutMs ?? 1500
      let renderedHtml =
        (await captureClinicalPrintHtml(rootId, data.paperSize, undefined, {
          timeoutMs: printTimeoutMs,
        })) ?? ''

      if (isAddendumMode && addendumParentId) {
        const result = await createClinicalFichaAddendum({
          parentId: addendumParentId,
          reason: addendumReason,
          payload: {
            ...data,
            addendumMeta: { reason: addendumReason.trim() },
          } as unknown as Record<string, unknown>,
          renderedHtml,
        })
        if (result.error) return { error: result.error }
        if (result.id) {
          recordIdRef.current = result.id
          setRecordId(result.id)
          setFinalizedAt(new Date().toISOString())
          if (!options?.skipOnSaved) onSaved?.(result.id)
          return { id: result.id }
        }
        return {}
      }

      const result = await saveClinicalFichaRecord({
        id: recordIdRef.current ?? undefined,
        schemaId,
        businessPatientId,
        professionalId,
        bookingId,
        patientPhone: patient.phone,
        patientName: patient.fullName,
        specialtyContext,
        payload: data as unknown as Record<string, unknown>,
        renderedHtml,
        skipDerivedDocs: options?.skipDerivedDocs,
      })
      if (result.error) return { error: result.error }
      if (result.id) {
        recordIdRef.current = result.id
        setRecordId(result.id)
        if (bookingId) {
          invalidateClinicalFichaSessionCache(businessId, bookingId, schemaId)
        }
        if (!options?.skipOnSaved) onSaved?.(result.id)
        return {
          id: result.id,
          createdPrescription: result.createdPrescription,
          createdTerm: result.createdTerm,
          createdDeclaration: result.createdDeclaration,
        }
      }
      return {}
    },
    [
      businessId,
      schemaId,
      businessPatientId,
      professionalId,
      bookingId,
      specialtyContext,
      onSaved,
      isAddendumMode,
      addendumParentId,
      addendumReason,
      patient,
    ],
  )

  const onPayloadChangeRef = useRef(onPayloadChange)
  onPayloadChangeRef.current = onPayloadChange
  const onAutosaveStatusRef = useRef(onAutosaveStatus)
  onAutosaveStatusRef.current = onAutosaveStatus
  const onSavedRef = useRef(onSaved)
  onSavedRef.current = onSaved
  const persistRecordRef = useRef(persistRecord)
  persistRecordRef.current = persistRecord
  const autosaveReadyRef = useRef(false)
  const autosaveGenRef = useRef(0)
  const lastSavedSnapshotRef = useRef(
    JSON.stringify(initialPayload ?? payload),
  )
  const payloadRef = useRef(payload)
  payloadRef.current = payload
  const enableAutosaveRef = useRef(enableAutosave)
  enableAutosaveRef.current = enableAutosave
  const isLockedRef = useRef(isLocked)
  isLockedRef.current = isLocked
  const isAddendumModeRef = useRef(isAddendumMode)
  isAddendumModeRef.current = isAddendumMode
  const seedDraftRef = useRef(false)

  const flushPendingAutosave = useCallback(async () => {
    if (
      !enableAutosaveRef.current ||
      isLockedRef.current ||
      isAddendumModeRef.current ||
      !autosaveReadyRef.current
    ) {
      return
    }
    const data = payloadRef.current
    const snapshot = JSON.stringify(data)
    if (snapshot === lastSavedSnapshotRef.current) return
    const gen = ++autosaveGenRef.current
    onAutosaveStatusRef.current?.('saving')
    const result = await persistRecordRef.current(data, {
      printTimeoutMs: 0,
      skipOnSaved: true,
      skipDerivedDocs: true,
    })
    if (gen !== autosaveGenRef.current) return
    if (result.error) {
      onAutosaveStatusRef.current?.('error')
      return
    }
    lastSavedSnapshotRef.current = snapshot
    onAutosaveStatusRef.current?.('saved')
    if (result.id) onSavedRef.current?.(result.id)
    onPayloadChangeRef.current?.(data)
  }, [])

  useRegisterClinicalAutosaveFlush(flushPendingAutosave)

  useEffect(() => {
    autosaveReadyRef.current = false
    lastSavedSnapshotRef.current = JSON.stringify(payloadRef.current)
  }, [schemaId, bookingId])

  const handleManualSave = useCallback(() => {
    if (isLocked || isAddendumMode) return
    setActionError(null)
    setIsSaving(true)
    void persistRecord(payload, { printTimeoutMs: 0 })
      .then(result => {
        if (result.error) {
          setActionError(result.error)
          return
        }
        lastSavedSnapshotRef.current = JSON.stringify(payload)
        onPayloadChangeRef.current?.(payload)
      })
      .finally(() => setIsSaving(false))
  }, [isLocked, isAddendumMode, persistRecord, payload])

  useEffect(() => {
    if (!enableAutosave || isLocked || isAddendumMode) return
    if (!autosaveReadyRef.current) {
      autosaveReadyRef.current = true
      lastSavedSnapshotRef.current = JSON.stringify(payloadRef.current)
      return
    }

    const gen = ++autosaveGenRef.current
    const timer = window.setTimeout(() => {
      if (gen !== autosaveGenRef.current) return
      const data = payloadRef.current
      const snapshot = JSON.stringify(data)
      if (snapshot === lastSavedSnapshotRef.current) return
      const hadId = Boolean(recordIdRef.current)
      onAutosaveStatusRef.current?.('saving')
      void persistRecordRef
        .current(data, { printTimeoutMs: 0, skipOnSaved: true, skipDerivedDocs: true })
        .then((result) => {
          if (gen !== autosaveGenRef.current) return
          if (result.error) {
            onAutosaveStatusRef.current?.('error')
            return
          }
          lastSavedSnapshotRef.current = snapshot
          onAutosaveStatusRef.current?.('saved')
          if (result.id && (!hadId || result.createdDeclaration)) {
            onSavedRef.current?.(result.id)
          }
          onPayloadChangeRef.current?.(data)
        })
    }, 2500)
    return () => window.clearTimeout(timer)
  }, [enableAutosave, isLocked, isAddendumMode, payload])

  useEffect(() => {
    return () => {
      if (
        !enableAutosaveRef.current ||
        isLockedRef.current ||
        isAddendumModeRef.current
      ) {
        return
      }
      if (!autosaveReadyRef.current) return
      const data = payloadRef.current
      const snapshot = JSON.stringify(data)
      if (snapshot === lastSavedSnapshotRef.current) return
      lastSavedSnapshotRef.current = snapshot
      void persistRecordRef
        .current(data, { printTimeoutMs: 0, skipOnSaved: true, skipDerivedDocs: true })
        .then(result => {
          if (result.error) return
          if (result.id) onSavedRef.current?.(result.id)
          onPayloadChangeRef.current?.(data)
        })
    }
  }, [])

  /** Abrir a ficha no atendimento já cria o rascunho. */
  useEffect(() => {
    if (!enableAutosave || isLocked || isAddendumMode || !bookingId) return
    if (recordIdRef.current || seedDraftRef.current) return
    seedDraftRef.current = true
    const seedGen = ++autosaveGenRef.current
    const data = payloadRef.current
    onAutosaveStatusRef.current?.('saving')
    void persistRecordRef
      .current(data, { printTimeoutMs: 0, skipOnSaved: true, skipDerivedDocs: true })
      .then((result) => {
        if (result.error) {
          seedDraftRef.current = false
          onAutosaveStatusRef.current?.('error')
          return
        }
        if (result.id) onSavedRef.current?.(result.id)
        if (seedGen !== autosaveGenRef.current) return
        lastSavedSnapshotRef.current = JSON.stringify(data)
        onAutosaveStatusRef.current?.('saved')
        onPayloadChangeRef.current?.(data)
      })
  }, [enableAutosave, isLocked, isAddendumMode, bookingId])

  useEffect(() => {
    if (!onPayloadChangeRef.current) return
    const timer = window.setTimeout(() => {
      onPayloadChangeRef.current?.(payload)
    }, 2000)
    return () => window.clearTimeout(timer)
  }, [payload])

  const ensureRecordId = useCallback(async (): Promise<string | null> => {
    if (recordIdRef.current) return recordIdRef.current
    const result = await persistRecord(payload)
    if (result.error) {
      setActionError(result.error)
      return null
    }
    return result.id ?? recordIdRef.current
  }, [persistRecord, payload])

  const handleGenerateDeclaration = () => {
    setActionError(null)
    startTransition(async () => {
      const id = await ensureRecordId()
      if (!id) return
      const result = await createDeclarationFromFicha(id)
      if (result.error) {
        setActionError(result.error)
        return
      }
      if (result.id) onDeclarationCreated?.(result.id, specialtyContext)
    })
  }

  const performFinalizeFicha = () => {
    setActionError(null)
    startTransition(async () => {
      const capturedHtml =
        (await captureClinicalPrintHtml(
          'psicanalise-record-print-root',
          payload.paperSize,
          undefined,
          { timeoutMs: 1500 },
        )) ?? ''
      const id = await ensureRecordId()
      if (!id) return
      const result = await finalizeClinicalFichaRecord(id)
      if (result.error) {
        setActionError(result.error)
        setShowFinalizeDialog(false)
        return
      }
      const finalizedAtIso = new Date().toISOString()
      setFinalizedAt(finalizedAtIso)
      setShowFinalizeDialog(false)
      if (recordIdRef.current) {
        onSaved?.(recordIdRef.current, {
          renderedHtml: capturedHtml || undefined,
          payload,
          finalizedAt: finalizedAtIso,
        })
      }
    })
  }

  const handleFichaExportPdf = async (paperSizeOverride?: PaperSize) => {
    const paperSize = paperSizeOverride ?? payload.paperSize
    if (paperSizeOverride && paperSizeOverride !== payload.paperSize) {
      setPayload((prev) => ({ ...prev, paperSize: paperSizeOverride }))
    }
    await handleExportPdf(
      {
        printRootId: 'psicanalise-record-print-root',
        paperSize,
      },
      buildClinicalPdfFilenameBase({
        patientName: payload.patient.fullName,
        docKind: 'ficha',
        date: payload.footer.date,
      }),
    )
  }

  const handleFichaPrint = async (paperSizeOverride?: PaperSize) => {
    const paperSize = paperSizeOverride ?? payload.paperSize
    if (paperSizeOverride && paperSizeOverride !== payload.paperSize) {
      setPayload((prev) => ({ ...prev, paperSize: paperSizeOverride }))
    }
    await handlePrint({
      printRootId: 'psicanalise-record-print-root',
      paperSize,
    })
  }

  const displayError = actionError ?? exportError
  const isBusy = isPending || isSaving

  const showFinalizeAction = !isLocked && !isAddendumMode && !bookingId
  const showGenerateActions = !isLocked && !hideDocumentActions && !isAddendumMode
  const showAddendumActions =
    !isLocked && !hideDocumentActions && isAddendumMode
  const showEditorChrome =
    Boolean(workspaceChrome) ||
    !compactChrome ||
    showFinalizeAction ||
    showGenerateActions ||
    showAddendumActions

  const documentActionButtons = (
    <>
      {showFinalizeAction || showGenerateActions ? (
        <div className="flex flex-wrap gap-2">
          {showFinalizeAction ? (
            <button
              type="button"
              onClick={() => setShowFinalizeDialog(true)}
              disabled={isBusy}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-medium text-on-primary transition-colors hover:bg-primary/90 disabled:opacity-60"
            >
              Salvar e finalizar
            </button>
          ) : null}
          {showGenerateActions ? (
            <button
              type="button"
              onClick={handleGenerateDeclaration}
              disabled={isBusy}
              className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-outline-variant/50 bg-surface px-4 py-2 text-sm font-medium text-on-surface transition-colors hover:bg-surface-container disabled:opacity-60"
            >
              <ScrollText className="h-4 w-4" />
              Gerar declaração de comparecimento
            </button>
          ) : null}
        </div>
      ) : null}
      {showAddendumActions ? (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setActionError(null)
              startTransition(async () => {
                const result = await persistRecord(payload)
                if (result.error) setActionError(result.error)
              })
            }}
            disabled={isBusy || !addendumReason.trim()}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-medium text-on-primary transition-colors hover:bg-primary/90 disabled:opacity-60"
          >
            {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Registrar correção
          </button>
        </div>
      ) : null}
    </>
  )

  return (
    <div className="space-y-4">
      {workspaceChrome ? (
        <div className="sticky top-0 z-30 -mx-1 border-b border-outline-variant/30 bg-surface/95 px-1 py-2.5 backdrop-blur-md supports-[backdrop-filter]:bg-surface/80">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                onClick={workspaceChrome.onBack}
                className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-primary hover:bg-primary/10"
              >
                <ArrowLeft className="h-4 w-4" />
                Voltar
              </button>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-on-surface">
                  {workspaceChrome.title}
                </p>
                {finalizedAt ? (
                  <p className="text-xs font-medium text-outline">Finalizada</p>
                ) : (
                  <p className="text-xs text-on-surface-variant">Psicanálise</p>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">{documentActionButtons}</div>
          </div>
        </div>
      ) : (
        <>
          {compactChrome && finalizedAt && !showEditorChrome ? (
            <p className="text-xs font-medium text-outline">Finalizada</p>
          ) : null}
          {showEditorChrome ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              {compactChrome ? (
                <div className="min-w-0">
                  {finalizedAt ? (
                    <p className="text-xs font-medium text-outline">Finalizada</p>
                  ) : null}
                </div>
              ) : (
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-widest text-primary/60">
                    Ficha clínica — Psicanálise
                  </p>
                  {finalizedAt ? (
                    <p className="mt-0.5 text-xs font-medium text-outline">Finalizada</p>
                  ) : null}
                </div>
              )}
              {documentActionButtons}
            </div>
          ) : null}
        </>
      )}

      {isAddendumMode ? (
        <p className="rounded-xl border border-amber-200/80 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          Adendo de correção — motivo: <strong>{addendumReason}</strong>
        </p>
      ) : null}

      {displayError ? (
        <p className="text-sm text-error" role="alert">
          {displayError}
        </p>
      ) : null}

      <PsicanaliseFichaDualPane
        payload={payload}
        onChange={setPayload}
        onPrint={handleFichaPrint}
        onExportPdf={handleFichaExportPdf}
        isExportingPdf={isExporting}
        isPrinting={isPrinting}
        exportPdfError={exportError}
        sectionsLocked={sectionsLocked}
        readOnly={isLocked}
        hideExportActions={compactChrome}
        compactChrome={compactChrome}
        hideCompactExportToolbar={hideCompactExportToolbar}
        hidePreview={hidePreview}
        toggleablePreview={toggleablePreview}
        onModuleSave={
          !enableAutosave && !isLocked && !isAddendumMode ? handleManualSave : undefined
        }
        isSaving={isSaving}
      />

      <FinalizeClinicalDocumentDialog
        open={showFinalizeDialog}
        documentLabel="Ficha clínica"
        isPending={isPending}
        onConfirm={performFinalizeFicha}
        onCancel={() => setShowFinalizeDialog(false)}
      />
    </div>
  )
}
