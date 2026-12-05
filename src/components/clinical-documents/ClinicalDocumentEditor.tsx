'use client'

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from 'react'
import { Loader2, Save } from 'lucide-react'
import {
  ClinicalAddendumButton,
  ClinicalDocumentChrome,
} from '@/components/clinical-documents/ClinicalDocumentChrome'
import { ClinicalExportToolbar } from '@/components/clinical-documents/ClinicalExportToolbar'
import { ClinicalFichaExportChrome } from '@/components/clinical-documents/ClinicalFichaExportHeaderSlot'
import DeclarationForm from '@/components/clinical-documents/DeclarationForm'
import DeclarationPreview from '@/components/clinical-documents/DeclarationPreview'
import PrescriptionForm from '@/components/clinical-documents/PrescriptionForm'
import PrescriptionPreview from '@/components/clinical-documents/PrescriptionPreview'
import ReceiptForm from '@/components/clinical-documents/ReceiptForm'
import ReceiptPreview from '@/components/clinical-documents/ReceiptPreview'
import { useClinicalDocumentExport } from '@/components/clinical-documents/hooks/use-clinical-document-export'
import { useRegisterClinicalAutosaveFlush } from '@/components/clinical-documents/hooks/use-register-clinical-autosave-flush'
import type { ClinicalEditorContext } from '@/lib/actions/clinical-editor-context'
import { createClinicalPrescriptionAddendum, finalizeClinicalPrescriptionRecord, saveClinicalDocument } from '@/lib/actions/clinical-documents'
import { FinalizeClinicalDocumentDialog } from '@/components/clinical-documents/FinalizeClinicalDocumentDialog'
import { AddendumReasonDialog } from '@/components/clinical-documents/AddendumReasonDialog'
import { captureClinicalPrintHtml } from '@/lib/clinical-documents/pdf/build-print-html-client'
import { resolvePrintRootIdForType } from '@/lib/clinical-documents/render/capture-print-root-html'
import {
  applyFooterCity,
  applyHeaderAndPaper,
  applyPatientName,
  withCadastroLogo,
} from '@/lib/clinical-documents/mappers/patient-prefill'
import { resolveDocumentHeader } from '@/lib/clinical-documents/mappers/document-header-resolver'
import type { DocumentIssuerMode } from '@/lib/clinical-documents/mappers/document-header-resolver'
import { resolveReceiptHeader } from '@/lib/clinical-documents/mappers/receipt-header'
import type { DocumentHeader } from '@/lib/clinical-documents/types/prescription'
import { formatCPF } from '@/lib/validation/br-format'
import {
  createEmptyDeclaration,
  createEmptyOpticalResponsibilityTerm,
  isOpticalResponsibilityDeclaration,
  resolveDeclarationVariant,
  type DeclarationPayload,
  type DeclarationVariant,
} from '@/lib/clinical-documents/types/declaration'
import {
  createEmptyPrescription,
  normalizePrescriptionPayload,
  type PaperSize,
  type PrescriptionPayload,
} from '@/lib/clinical-documents/types/prescription'
import {
  createEmptyReceipt,
  resolveReceiptPrintPaperSize,
  type ReceiptPayload,
} from '@/lib/clinical-documents/types/receipt'
import type { ClinicalDocumentType, ClinicalSpecialtyContext } from '@/lib/clinical-documents/types/specialty-context'
import { getPrescriptionCylinderAxisError } from '@/lib/clinical-documents/validate/validate-cylinder-axis'
import {
  buildClinicalPdfFilenameBase,
  clinicalDocKindFromDocumentType,
} from '@/lib/clinical-documents/pdf/build-pdf-filename'
import {
  downloadStoredClinicalPdf,
  fetchStoredClinicalPdfBlob,
  printStoredClinicalPdfBlob,
} from '@/lib/clinical-documents/pdf/export-stored-clinical-document'

type ClinicalDocumentEditorProps = {
  businessId: string
  businessPatientId: string
  professionalId: string
  bookingId?: string | null
  documentType: ClinicalDocumentType
  editorContext: ClinicalEditorContext
  patientName: string
  /** CPF do cadastro — preenche recibo (payerCpf) quando vazio. */
  patientCpf?: string | null
  specialtyContext?: ClinicalSpecialtyContext
  sourceFichaId?: string | null
  initialDocumentId?: string | null
  initialPayload?: Record<string, unknown> | null
  initialFinalizedAt?: string | null
  documentIssuerMode?: DocumentIssuerMode
  /** Modo adendo: cria novo registro vinculado ao pai finalizado. */
  addendumParentId?: string | null
  addendumReason?: string
  receiptPrefill?: ReceiptPayload | null
  /** Variante da declaração: comparecimento (padrão) ou termo de responsabilidade óptica. */
  declarationVariant?: DeclarationVariant
  readOnly?: boolean
  onSaved?: (
    id: string,
    meta?: {
      renderedHtml?: string
      payload?: Record<string, unknown>
      finalizedAt?: string | null
    },
  ) => void
  /** No modo atendimento: persiste rascunho com debounce ao editar. */
  enableAutosave?: boolean
  onAutosaveStatus?: (status: 'saving' | 'saved' | 'error') => void
  /** Receita vinculada à ficha: grau somente leitura. */
  rxFieldsLocked?: boolean
  /**
   * Permite iniciar adendo a partir da receita finalizada (ex.: atendimento encerrado).
   * Só aplica a `prescription`.
   */
  allowAddendum?: boolean
  /** parent_id do documento aberto — se preenchido, não oferece adendo. */
  initialParentId?: string | null
  /** Id da raiz; novos adendos sempre apontam para este id. */
  addendumRootId?: string | null
  /**
   * Cabeçalho dedicado do workspace do paciente (criação avulsa):
   * volta + título + Baixar/Imprimir + ação unificada.
   */
  workspaceChrome?: {
    title: string
    onBack: () => void
  } | null
  /**
   * Oculta o bloco "Documento clínico / título" — ex.: atendimento já mostra
   * o título no AtendimentoShell.
   */
  hideHeading?: boolean
}

function editorPrefillContext(editorContext: ClinicalEditorContext) {
  return {
    professionalHeader: editorContext.professionalHeader,
    clinicHeader: editorContext.clinicHeader,
    clinicCity: editorContext.clinicCity,
    defaultPaperSize: editorContext.defaultPaperSize,
  }
}

function resolveReceiptPayerCpf(
  existing: string | undefined,
  patientCpf: string | null | undefined,
): string {
  if (existing?.trim()) return existing.trim()
  const fromCadastro = patientCpf?.trim()
  if (!fromCadastro) return ''
  return formatCPF(fromCadastro)
}

function buildInitialPayload(
  documentType: ClinicalDocumentType,
  editorContext: ClinicalEditorContext,
  patientName: string,
  specialtyContext: ClinicalSpecialtyContext | undefined,
  receiptPrefill: ReceiptPayload | null | undefined,
  stored?: Record<string, unknown> | null,
  documentIssuerMode?: DocumentIssuerMode,
  declarationVariant: DeclarationVariant = 'attendance',
  patientCpf?: string | null,
): PrescriptionPayload | DeclarationPayload | ReceiptPayload {
  const prefill = editorPrefillContext(editorContext)
  const issuerMode: DocumentIssuerMode = documentIssuerMode ?? 'professional'

  const resolvedHeader = withCadastroLogo(
    documentIssuerMode
      ? resolveDocumentHeader(
          documentIssuerMode,
          editorContext.professionalHeader,
          editorContext.clinicHeader,
        )
      : editorContext.professionalHeader,
    prefill,
    issuerMode,
  )

  const receiptIssuerMode: DocumentIssuerMode =
    documentIssuerMode ?? editorContext.receiptIssuerMode
  const receiptHeader = withCadastroLogo(
    documentIssuerMode
      ? resolvedHeader
      : resolveReceiptHeader(editorContext),
    prefill,
    receiptIssuerMode,
  )

  const withCity = <T extends { footer: { city: string } }>(payload: T): T =>
    applyFooterCity(payload, editorContext.clinicCity)

  const applyCadastroHeader = <
    T extends { header: DocumentHeader; paperSize: PaperSize; patient?: { fullName: string } },
  >(
    payload: T,
    header: DocumentHeader,
  ): T => {
    const withHeader = applyHeaderAndPaper(
      payload,
      header,
      payload.paperSize ?? editorContext.defaultPaperSize,
    )
    if (payload.patient && 'fullName' in payload.patient) {
      return applyPatientName(
        withHeader as T & { patient: { fullName: string } },
        patientName,
      )
    }
    return withHeader
  }

  if (stored && typeof stored === 'object') {
    if (documentType === 'prescription') {
      const rx = normalizePrescriptionPayload(stored)
      if (documentIssuerMode) {
        return withCity(applyCadastroHeader(rx, resolvedHeader))
      }
      return withCity(rx)
    }
    if (documentType === 'declaration') {
      const storedVariant = resolveDeclarationVariant(
        (stored as DeclarationPayload).variant,
      )
      const base =
        storedVariant === 'optical_responsibility'
          ? createEmptyOpticalResponsibilityTerm()
          : createEmptyDeclaration(specialtyContext ?? 'optometria')
      const merged = {
        ...base,
        ...stored,
        variant: storedVariant,
      } as DeclarationPayload
      return withCity(applyCadastroHeader(merged, resolvedHeader))
    }
    const receipt = { ...createEmptyReceipt(), ...stored } as ReceiptPayload
    return withCity(
      applyCadastroHeader(
        {
          ...receipt,
          payerName: receipt.payerName.trim() || patientName,
          payerCpf: resolveReceiptPayerCpf(receipt.payerCpf, patientCpf),
        },
        receiptHeader,
      ),
    )
  }

  if (documentType === 'prescription') {
    return withCity(
      applyCadastroHeader(
        createEmptyPrescription(),
        resolvedHeader,
      ),
    )
  }

  if (documentType === 'declaration') {
    if (declarationVariant === 'optical_responsibility') {
      return withCity(
        applyCadastroHeader(
          createEmptyOpticalResponsibilityTerm(),
          resolvedHeader,
        ),
      )
    }
    const specialty = specialtyContext ?? 'optometria'
    const texts = editorContext.settings[specialty]
    const base = createEmptyDeclaration(specialty)
    return withCity(
      applyCadastroHeader(
        {
          ...base,
          title: texts.title,
          declarationText: texts.declarationText,
          attendanceText: texts.attendanceText,
          variant: 'attendance' as const,
        },
        resolvedHeader,
      ),
    )
  }

  const receiptBase = receiptPrefill ?? createEmptyReceipt()
  return withCity(
    applyCadastroHeader(
      {
        ...receiptBase,
        payerName: receiptBase.payerName || patientName,
        payerCpf: resolveReceiptPayerCpf(receiptBase.payerCpf, patientCpf),
      },
      receiptHeader,
    ),
  )
}

export function ClinicalDocumentEditor({
  businessPatientId,
  professionalId,
  bookingId,
  documentType,
  editorContext,
  patientName,
  patientCpf = null,
  specialtyContext,
  sourceFichaId,
  initialDocumentId,
  initialPayload,
  initialFinalizedAt = null,
  documentIssuerMode,
  addendumParentId = null,
  addendumReason = '',
  receiptPrefill,
  declarationVariant = 'attendance',
  readOnly = false,
  onSaved,
  enableAutosave = false,
  onAutosaveStatus,
  rxFieldsLocked = false,
  allowAddendum = false,
  initialParentId = null,
  addendumRootId = null,
  workspaceChrome = null,
  hideHeading = false,
}: ClinicalDocumentEditorProps) {
  const [startedAddendum, setStartedAddendum] = useState<{
    parentId: string
    reason: string
  } | null>(null)
  const [addendumPromptOpen, setAddendumPromptOpen] = useState(false)
  const [documentParentId, setDocumentParentId] = useState<string | null>(initialParentId)

  const effectiveAddendumParentId = addendumParentId ?? startedAddendum?.parentId ?? null
  const effectiveAddendumReason = addendumReason || startedAddendum?.reason || ''
  const isAddendumMode = Boolean(effectiveAddendumParentId)
  const [documentId, setDocumentId] = useState(initialDocumentId ?? null)
  const [finalizedAt, setFinalizedAt] = useState<string | null>(initialFinalizedAt)
  const isPrescriptionLocked =
    documentType === 'prescription' && Boolean(finalizedAt) && !isAddendumMode
  const isEditable = (!readOnly || isAddendumMode) && !isPrescriptionLocked
  const isViewMode = !isEditable && !isAddendumMode
  const addendumTargetId = addendumRootId ?? (!documentParentId ? documentId : null)
  const canStartAddendum =
    allowAddendum &&
    documentType === 'prescription' &&
    Boolean(finalizedAt) &&
    Boolean(addendumTargetId) &&
    !isAddendumMode
  const documentIdRef = useRef(documentId)
  const autosaveReadyRef = useRef(false)
  const lastSavedSnapshotRef = useRef(JSON.stringify(initialPayload ?? null))
  const onAutosaveStatusRef = useRef(onAutosaveStatus)
  onAutosaveStatusRef.current = onAutosaveStatus
  const onSavedRef = useRef(onSaved)
  onSavedRef.current = onSaved
  useEffect(() => {
    documentIdRef.current = documentId
  }, [documentId])
  useEffect(() => {
    autosaveReadyRef.current = false
    lastSavedSnapshotRef.current = JSON.stringify(initialPayload ?? null)
  }, [documentType, initialDocumentId, declarationVariant])

  const [payload, setPayload] = useState(() =>
    buildInitialPayload(
      documentType,
      editorContext,
      patientName,
      specialtyContext,
      receiptPrefill,
      initialPayload,
      documentIssuerMode,
      declarationVariant,
      patientCpf,
    ),
  )
  const [saveError, setSaveError] = useState<string | null>(null)
  const [showFinalizeDialog, setShowFinalizeDialog] = useState(false)
  /** Esconde form/preview ao salvar no workspace — evita “tela do documento” antes do preview. */
  const [handoffToPreview, setHandoffToPreview] = useState(false)
  const [isPending, startTransition] = useTransition()
  const { handlePrint, handleExportPdf, isExporting, isPrinting, exportError } =
    useClinicalDocumentExport()

  const prescriptionCylinderAxisError = useMemo(() => {
    if (documentType !== 'prescription') return null
    return getPrescriptionCylinderAxisError(payload as PrescriptionPayload)
  }, [documentType, payload])

  const resolvePaperSize = (): PaperSize => {
    if (documentType === 'prescription') {
      return (payload as PrescriptionPayload).paperSize
    }
    if (documentType === 'declaration') {
      return (payload as DeclarationPayload).paperSize
    }
    return resolveReceiptPrintPaperSize(payload as ReceiptPayload)
  }

  const persistDocument = useCallback(
    async (
      data: PrescriptionPayload | DeclarationPayload | ReceiptPayload,
      options?: { skipOnSaved?: boolean; renderedHtml?: string },
    ): Promise<{ error?: string; id?: string; renderedHtml?: string }> => {
      if (documentType === 'prescription' && !options?.skipOnSaved) {
        const rxError = getPrescriptionCylinderAxisError(data as PrescriptionPayload)
        if (rxError) return { error: rxError }
      }

      const rootId = resolvePrintRootIdForType(documentType)
      const paper =
        documentType === 'prescription'
          ? (data as PrescriptionPayload).paperSize
          : documentType === 'declaration'
            ? (data as DeclarationPayload).paperSize
            : resolveReceiptPrintPaperSize(data as ReceiptPayload)
      const renderedHtml =
        options?.renderedHtml ??
        ((await captureClinicalPrintHtml(rootId, paper, undefined, {
          // Autosave também captura: receitas de atendimento só persistem via debounce
          // e, sem HTML, a visualização no workspace fica em branco após finalizar.
          timeoutMs: 1500,
        })) ??
          '')
      if (!renderedHtml && !enableAutosave) {
        return {
          error: 'Não foi possível gerar a pré-visualização para salvar.',
        }
      }

      if (isAddendumMode && effectiveAddendumParentId) {
        const result = await createClinicalPrescriptionAddendum({
          parentId: effectiveAddendumParentId,
          reason: effectiveAddendumReason,
          payload: data as unknown as Record<string, unknown>,
          renderedHtml,
        })
        if (result.error) return { error: result.error }
        if (result.id) {
          documentIdRef.current = result.id
          setDocumentId(result.id)
          setDocumentParentId(effectiveAddendumParentId)
          setStartedAddendum(null)
          setFinalizedAt(new Date().toISOString())
          if (!options?.skipOnSaved) onSaved?.(result.id)
          return { id: result.id, renderedHtml }
        }
        return {}
      }

      const result = await saveClinicalDocument({
        id: documentIdRef.current ?? undefined,
        businessPatientId,
        professionalId,
        bookingId,
        documentType,
        sourceFichaId,
        payload: data as unknown as Record<string, unknown>,
        renderedHtml,
      })
      if (result.error) return { error: result.error }
      if (result.id) {
        documentIdRef.current = result.id
        setDocumentId(result.id)
        if (!options?.skipOnSaved) onSaved?.(result.id)
        return { id: result.id, renderedHtml }
      }
      return {}
    },
    [
      businessPatientId,
      professionalId,
      bookingId,
      documentType,
      sourceFichaId,
      onSaved,
      isAddendumMode,
      effectiveAddendumParentId,
      effectiveAddendumReason,
      enableAutosave,
    ],
  )

  const persistDocumentRef = useRef(persistDocument)
  persistDocumentRef.current = persistDocument
  const payloadRef = useRef(payload)
  payloadRef.current = payload
  const isEditableRef = useRef(isEditable)
  isEditableRef.current = isEditable
  const isAddendumModeRef = useRef(isAddendumMode)
  isAddendumModeRef.current = isAddendumMode
  const enableAutosaveRef = useRef(enableAutosave)
  enableAutosaveRef.current = enableAutosave
  const documentTypeRef = useRef(documentType)
  documentTypeRef.current = documentType
  const autosaveGenRef = useRef(0)

  const flushPendingAutosave = useCallback(async () => {
    if (
      !enableAutosaveRef.current ||
      !isEditableRef.current ||
      isAddendumModeRef.current ||
      !autosaveReadyRef.current
    ) {
      return
    }
    const data = payloadRef.current
    const snapshot = JSON.stringify(data)
    if (snapshot === lastSavedSnapshotRef.current) return
    autosaveGenRef.current += 1
    onAutosaveStatusRef.current?.('saving')
    const result = await persistDocumentRef.current(data, { skipOnSaved: true })
    if (result.error) {
      onAutosaveStatusRef.current?.('error')
      return
    }
    lastSavedSnapshotRef.current = snapshot
    onAutosaveStatusRef.current?.('saved')
    if (result.id) onSavedRef.current?.(result.id)
  }, [])

  useRegisterClinicalAutosaveFlush(flushPendingAutosave)

  useEffect(() => {
    if (!enableAutosave || !isEditable || isAddendumMode) return
    if (!autosaveReadyRef.current) {
      autosaveReadyRef.current = true
      lastSavedSnapshotRef.current = JSON.stringify(payload)
      return
    }
    const snapshot = JSON.stringify(payload)
    if (snapshot === lastSavedSnapshotRef.current) return

    const timer = window.setTimeout(() => {
      const gen = ++autosaveGenRef.current
      const hadId = Boolean(documentIdRef.current)
      onAutosaveStatusRef.current?.('saving')
      void persistDocumentRef.current(payload, { skipOnSaved: true }).then((result) => {
        if (gen !== autosaveGenRef.current) return
        if (result.error) {
          onAutosaveStatusRef.current?.('error')
          return
        }
        lastSavedSnapshotRef.current = snapshot
        onAutosaveStatusRef.current?.('saved')
        if (result.id && !hadId) onSavedRef.current?.(result.id)
      })
    }, 1500)
    return () => window.clearTimeout(timer)
  }, [enableAutosave, isEditable, isAddendumMode, documentType, payload])

  /** Troca de aba desmonta o editor antes do debounce — grava o pendente. */
  useEffect(() => {
    return () => {
      if (!enableAutosaveRef.current || !isEditableRef.current || isAddendumModeRef.current) {
        return
      }
      if (!autosaveReadyRef.current) return
      const data = payloadRef.current
      const snapshot = JSON.stringify(data)
      if (snapshot === lastSavedSnapshotRef.current) return
      lastSavedSnapshotRef.current = snapshot
      void persistDocumentRef.current(data, { skipOnSaved: true }).then((result) => {
        if (result.error) return
        if (result.id) onSavedRef.current?.(result.id)
      })
    }
  }, [])

  const handleSave = () => {
    if (!isEditable) return
    setSaveError(null)
    startTransition(async () => {
      const paper = resolvePaperSize()
      const capturedHtml = workspaceChrome
        ? ((await captureClinicalPrintHtml(
            resolvePrintRootIdForType(documentType),
            paper,
            undefined,
            { timeoutMs: 1500 },
          )) ?? '')
        : undefined
      if (workspaceChrome) {
        if (!capturedHtml) {
          setSaveError('Não foi possível gerar a pré-visualização para salvar.')
          return
        }
        setHandoffToPreview(true)
      }
      const result = await persistDocument(payload, {
        skipOnSaved: Boolean(workspaceChrome),
        renderedHtml: capturedHtml,
      })
      if (result.error) {
        setHandoffToPreview(false)
        setSaveError(result.error)
        return
      }
      const id = result.id ?? documentIdRef.current
      if (workspaceChrome && id) {
        onSaved?.(id, {
          renderedHtml: result.renderedHtml,
          payload: payload as unknown as Record<string, unknown>,
          finalizedAt: null,
        })
      }
    })
  }

  const canFinalizeStandalonePrescription =
    documentType === 'prescription' &&
    !bookingId &&
    !isAddendumMode &&
    isEditable

  const resolveExportFilenameBase = () => {
    if (documentType === 'prescription') {
      const rx = payload as PrescriptionPayload
      return buildClinicalPdfFilenameBase({
        patientName: rx.patient.fullName || patientName,
        docKind: 'rx',
        date: rx.footer.date,
      })
    }
    if (documentType === 'declaration') {
      const decl = payload as DeclarationPayload
      return buildClinicalPdfFilenameBase({
        patientName: decl.patient.fullName || patientName,
        docKind: clinicalDocKindFromDocumentType('declaration', decl),
        date: decl.footer.date,
      })
    }
    const receipt = payload as ReceiptPayload
    return buildClinicalPdfFilenameBase({
      patientName: receipt.payerName || patientName,
      docKind: 'recibo',
      date: receipt.footer.date,
    })
  }

  const runClientExport = async (kind: 'pdf' | 'print', paperSize: PaperSize) => {
    if (kind === 'pdf') {
      await handleExportPdf(
        {
          printRootId: resolvePrintRootIdForType(documentType),
          paperSize,
        },
        resolveExportFilenameBase(),
      )
      return
    }
    await handlePrint({
      printRootId: resolvePrintRootIdForType(documentType),
      paperSize,
    })
  }

  const performFinalizePrescription = () => {
    if (!canFinalizeStandalonePrescription) return
    setSaveError(null)
    setShowFinalizeDialog(false)
    startTransition(async () => {
      const paper = resolvePaperSize()
      const capturedHtml =
        (await captureClinicalPrintHtml(
          resolvePrintRootIdForType(documentType),
          paper,
          undefined,
          { timeoutMs: 1500 },
        )) ?? ''
      if (!capturedHtml) {
        setSaveError('Não foi possível gerar a pré-visualização para salvar.')
        return
      }
      if (workspaceChrome) setHandoffToPreview(true)
      const saveResult = await persistDocument(payload, {
        skipOnSaved: true,
        renderedHtml: capturedHtml,
      })
      if (saveResult.error) {
        setHandoffToPreview(false)
        setSaveError(saveResult.error)
        return
      }
      const id = documentIdRef.current
      if (!id) {
        setHandoffToPreview(false)
        setSaveError('Salve a receita antes de finalizar.')
        return
      }
      const result = await finalizeClinicalPrescriptionRecord(id)
      if (result.error) {
        setHandoffToPreview(false)
        setSaveError(result.error)
        return
      }
      const finalizedAt = new Date().toISOString()
      onSaved?.(id, {
        renderedHtml: saveResult.renderedHtml,
        payload: payload as unknown as Record<string, unknown>,
        finalizedAt,
      })
    })
  }

  const exportStoredOrLive = async (kind: 'pdf' | 'print', paperSize: PaperSize) => {
    if (isViewMode && documentIdRef.current) {
      setSaveError(null)
      try {
        if (kind === 'pdf') {
          await downloadStoredClinicalPdf(
            {
              source: 'document',
              id: documentIdRef.current,
              documentType,
            },
            resolveExportFilenameBase(),
            paperSize,
          )
        } else {
          const blob = await fetchStoredClinicalPdfBlob({
            source: 'document',
            id: documentIdRef.current,
            documentType,
          })
          printStoredClinicalPdfBlob(blob)
        }
        return
      } catch {
        // Sem HTML persistido (autosave antigo): gera a partir do preview em tela.
      }
    }

    if (paperSize !== resolvePaperSize()) {
      setPayload({ ...payload, paperSize } as typeof payload)
    }
    await runClientExport(kind, paperSize)
  }

  const resolveExportPaperSize = (paperSizeOverride?: PaperSize): PaperSize => {
    if (documentType === 'receipt') {
      const receipt = payload as ReceiptPayload
      return resolveReceiptPrintPaperSize({
        ...receipt,
        paperSize: paperSizeOverride ?? receipt.paperSize,
      })
    }
    return paperSizeOverride ?? resolvePaperSize()
  }

  const handlePdfExport = async (paperSizeOverride?: PaperSize) => {
    await exportStoredOrLive('pdf', resolveExportPaperSize(paperSizeOverride))
  }

  const handleDocumentPrint = async (paperSizeOverride?: PaperSize) => {
    await exportStoredOrLive('print', resolveExportPaperSize(paperSizeOverride))
  }

  const displayError =
    saveError ??
    exportError ??
    // Receita: o alerta de eixo fica no PrescriptionForm (junto aos campos).
    (documentType === 'prescription' ? null : prescriptionCylinderAxisError)

  const titles: Record<ClinicalDocumentType, string> = {
    prescription: 'Receita',
    declaration: isOpticalResponsibilityDeclaration(payload as DeclarationPayload)
      ? 'Termo de declaração de prescrição'
      : 'Declaração de Comparecimento',
    receipt: 'Recibo',
  }

  if (workspaceChrome && handoffToPreview) {
    return (
      <div className="flex min-h-[40vh] flex-col items-center justify-center gap-3 px-4 py-16 text-on-surface-variant">
        <Loader2 className="h-6 w-6 animate-spin text-primary" aria-hidden />
        <p className="text-sm font-medium">Salvando documento…</p>
        {displayError ? (
          <p className="text-sm text-error" role="alert">
            {displayError}
          </p>
        ) : null}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {workspaceChrome ? (
        <ClinicalDocumentChrome
          title={workspaceChrome.title}
          onBack={workspaceChrome.onBack}
          statusLabel={isPrescriptionLocked ? 'Finalizada' : null}
          actions={
            <>
              {canStartAddendum ? (
                <ClinicalAddendumButton onClick={() => setAddendumPromptOpen(true)} />
              ) : null}
              {isEditable && !isAddendumMode && canFinalizeStandalonePrescription ? (
                <button
                  type="button"
                  onClick={() => setShowFinalizeDialog(true)}
                  disabled={isPending || Boolean(prescriptionCylinderAxisError)}
                  className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-on-primary transition-colors hover:bg-primary/90 disabled:opacity-60"
                >
                  {isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                  <span className="hidden sm:inline">Salvar e finalizar</span>
                  <span className="sm:hidden">Salvar</span>
                </button>
              ) : null}
              {isEditable && !isAddendumMode && !canFinalizeStandalonePrescription && !enableAutosave ? (
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={
                    isPending ||
                    (documentType === 'prescription' && Boolean(prescriptionCylinderAxisError))
                  }
                  className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-on-primary transition-colors hover:bg-primary/90 disabled:opacity-60"
                >
                  {isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                  Salvar
                </button>
              ) : null}
              {isAddendumMode && isEditable && documentType === 'prescription' ? (
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={
                    isPending ||
                    Boolean(prescriptionCylinderAxisError) ||
                    !effectiveAddendumReason.trim()
                  }
                  className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-on-primary transition-colors hover:bg-primary/90 disabled:opacity-60"
                >
                  {isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                  <span className="hidden sm:inline">Registrar correção</span>
                  <span className="sm:hidden">Salvar</span>
                </button>
              ) : null}
              {!isEditable ? (
                <ClinicalExportToolbar
                  paperSize={resolvePaperSize() === 'a5' ? 'a5' : 'a4'}
                  onPaperSizeChange={(size) => {
                    if (documentType === 'prescription') {
                      setPayload({ ...(payload as PrescriptionPayload), paperSize: size })
                      return
                    }
                    if (documentType === 'declaration') {
                      setPayload({ ...(payload as DeclarationPayload), paperSize: size })
                      return
                    }
                    const receipt = payload as ReceiptPayload
                    setPayload({
                      ...receipt,
                      paperSize: size,
                      copies: size === 'a5' ? 1 : receipt.copies,
                    })
                  }}
                  onDownloadPdf={(size) => handlePdfExport(size)}
                  onPrint={(size) => handleDocumentPrint(size)}
                  isExporting={isExporting}
                  isPrinting={isPrinting}
                  exportError={exportError}
                />
              ) : null}
            </>
          }
        />
      ) : hideHeading ? (
        canStartAddendum ? (
          <button
            type="button"
            onClick={() => setAddendumPromptOpen(true)}
            className="cursor-pointer rounded-xl border border-amber-300/80 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-950"
          >
            Corrigir (adendo)
          </button>
        ) : null
      ) : (
        <>
          {canStartAddendum ? (
            <button
              type="button"
              onClick={() => setAddendumPromptOpen(true)}
              className="cursor-pointer rounded-xl border border-amber-300/80 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-950"
            >
              Corrigir (adendo)
            </button>
          ) : null}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-primary/60">
                Documento clínico
              </p>
              <p className="text-sm font-semibold text-on-surface">{titles[documentType]}</p>
              {isPrescriptionLocked ? (
                <p className="mt-0.5 text-xs font-medium text-outline">Finalizada</p>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-2">
              {isAddendumMode && isEditable && documentType === 'prescription' ? (
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={
                    isPending ||
                    Boolean(prescriptionCylinderAxisError) ||
                    !effectiveAddendumReason.trim()
                  }
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-medium text-on-primary transition-colors hover:bg-primary/90 disabled:opacity-60"
                >
                  {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  Registrar correção
                </button>
              ) : null}
              {isEditable && !isAddendumMode && canFinalizeStandalonePrescription ? (
                <button
                  type="button"
                  onClick={() => setShowFinalizeDialog(true)}
                  disabled={isPending || Boolean(prescriptionCylinderAxisError)}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-medium text-on-primary transition-colors hover:bg-primary/90 disabled:opacity-60"
                >
                  {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  Salvar e finalizar
                </button>
              ) : null}
              {isEditable &&
              !isAddendumMode &&
              !enableAutosave &&
              !canFinalizeStandalonePrescription ? (
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={
                    isPending ||
                    (documentType === 'prescription' && Boolean(prescriptionCylinderAxisError))
                  }
                  className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-medium text-on-primary transition-colors hover:bg-primary/90 disabled:opacity-60"
                >
                  {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  Salvar
                </button>
              ) : null}
              {isPrescriptionLocked || isViewMode ? (
                <>
                  <button
                    type="button"
                    onClick={() => void handleDocumentPrint()}
                    disabled={isPrinting}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-outline-variant/50 bg-surface px-4 py-2 text-sm font-medium text-on-surface transition-colors hover:bg-surface-container disabled:opacity-60"
                  >
                    Imprimir
                  </button>
                  <button
                    type="button"
                    onClick={() => void handlePdfExport()}
                    disabled={isExporting}
                    className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-outline-variant/50 bg-surface px-4 py-2 text-sm font-medium text-on-surface transition-colors hover:bg-surface-container disabled:opacity-60"
                  >
                    PDF
                  </button>
                </>
              ) : null}
            </div>
          </div>
        </>
      )}

      {isAddendumMode && isEditable ? (
        <p className="rounded-xl border border-amber-200/80 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          Adendo de correção — motivo: <strong>{effectiveAddendumReason}</strong>
        </p>
      ) : null}

      {displayError ? (
        <p className="text-sm text-error" role="alert">
          {displayError}
        </p>
      ) : null}

      {hideHeading && !isEditable ? (
        <ClinicalFichaExportChrome
          paperSize={resolvePaperSize() === 'a5' ? 'a5' : 'a4'}
          onPaperSizeChange={(size) => {
            if (documentType === 'prescription') {
              setPayload({ ...(payload as PrescriptionPayload), paperSize: size })
              return
            }
            if (documentType === 'declaration') {
              setPayload({ ...(payload as DeclarationPayload), paperSize: size })
              return
            }
            const receipt = payload as ReceiptPayload
            setPayload({
              ...receipt,
              paperSize: size,
              copies: size === 'a5' ? 1 : receipt.copies,
            })
          }}
          onDownloadPdf={(size) => handlePdfExport(size)}
          onPrint={(size) => handleDocumentPrint(size)}
          isExporting={isExporting}
          isPrinting={isPrinting}
          exportError={exportError}
        />
      ) : null}

      {(() => {
        // Workspace em edição: só o formulário. Preview off-screen para capturar HTML no save.
        // Em visualização (receita finalizada sem HTML persistido), o preview precisa ficar visível.
        const hideLivePreview = Boolean(workspaceChrome) && isEditable
        const previewShellClass = hideLivePreview
          ? 'pointer-events-none absolute left-[-9999px] top-0 w-[210mm]'
          : 'min-w-0'
        const formGrid = (
          <div
            className={
              hideLivePreview || !isEditable
                ? 'relative grid grid-cols-1 gap-4'
                : 'grid grid-cols-1 gap-4 xl:grid-cols-2'
            }
          >
            {isEditable && documentType === 'prescription' ? (
              <div className="min-w-0">
                <PrescriptionForm
                  value={payload as PrescriptionPayload}
                  onChange={(next) => setPayload(next)}
                  onPrint={handleDocumentPrint}
                  onExportPdf={handlePdfExport}
                  isExportingPdf={isExporting}
                  isPrinting={isPrinting}
                  exportPdfError={exportError}
                  rxFieldsLocked={rxFieldsLocked && !isAddendumMode}
                  unlinkedFromClinicalRecord={!sourceFichaId}
                  hideExportActions={Boolean(workspaceChrome)}
                />
              </div>
            ) : null}
            {isEditable && documentType === 'declaration' ? (
              <DeclarationForm
                value={payload as DeclarationPayload}
                onChange={(next) => setPayload(next)}
                onPrint={handleDocumentPrint}
                onExportPdf={handlePdfExport}
                isExportingPdf={isExporting}
                isPrinting={isPrinting}
                exportPdfError={exportError}
                hideExportActions={Boolean(workspaceChrome)}
              />
            ) : null}
            {isEditable && documentType === 'receipt' ? (
              <ReceiptForm
                value={payload as ReceiptPayload}
                onChange={(next) => setPayload(next)}
                onPrint={handleDocumentPrint}
                onExportPdf={handlePdfExport}
                isExportingPdf={isExporting}
                isPrinting={isPrinting}
                exportPdfError={exportError}
                hideExportActions={Boolean(workspaceChrome)}
              />
            ) : null}

            {documentType === 'prescription' ? (
              <div className={previewShellClass} aria-hidden={hideLivePreview}>
                <PrescriptionPreview data={payload as PrescriptionPayload} />
              </div>
            ) : null}
            {documentType === 'declaration' ? (
              <div className={previewShellClass} aria-hidden={hideLivePreview}>
                <DeclarationPreview data={payload as DeclarationPayload} />
              </div>
            ) : null}
            {documentType === 'receipt' ? (
              <div className={previewShellClass} aria-hidden={hideLivePreview}>
                <ReceiptPreview data={payload as ReceiptPayload} />
              </div>
            ) : null}
          </div>
        )

        // Export no workspace só no preview pós-salvar; sem slot de header.
        return formGrid
      })()}

      <FinalizeClinicalDocumentDialog
        open={showFinalizeDialog}
        documentLabel="Receita"
        isPending={isPending}
        onConfirm={performFinalizePrescription}
        onCancel={() => setShowFinalizeDialog(false)}
      />
      <AddendumReasonDialog
        open={addendumPromptOpen}
        onCancel={() => setAddendumPromptOpen(false)}
        onConfirm={(reason) => {
          const parentId = addendumTargetId
          if (!parentId) return
          setStartedAddendum({ parentId, reason })
          setFinalizedAt(null)
          setAddendumPromptOpen(false)
        }}
      />
    </div>
  )
}
