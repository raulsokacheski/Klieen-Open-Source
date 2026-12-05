'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeft,
  ClipboardList,
  Paperclip,
  Pill,
  Receipt,
  ScrollText,
} from 'lucide-react'
import { ClinicalProntuarioFichaPanel } from '@/components/clinical-documents/ClinicalProntuarioFichaPanel'
import { ClinicalDocumentEditor } from '@/components/clinical-documents/ClinicalDocumentEditor'
import { FilesModule } from '@/components/prontuario/modules/FilesModule'
import type { ClinicalEditorContext } from '@/lib/actions/clinical-editor-context'
import { getCachedClinicalFichaForSession, invalidateClinicalFichaSessionCache } from '@/lib/clinical-documents/clinical-ficha-session-cache'
import { createPrescriptionFromFicha } from '@/lib/actions/clinical-ficha'
import type { FileEntry, PatientProntuario } from '@/lib/actions/prontuario'
import {
  canCreateClinicalDocumentType,
  type ClinicalDocumentAccessMode,
  type ClinicalDocumentAccessOptions,
} from '@/lib/clinical-documents/clinical-document-access'
import { clinicalRecordHasPrescribedRx } from '@/lib/clinical-documents/clinical-record-has-prescribed-rx'
import {
  mapFichaToPrescription,
  mergePrescriptionFromFicha,
} from '@/lib/clinical-documents/mappers/ficha-to-prescription'
import {
  createEmptyPrescription,
  normalizePrescriptionPayload,
} from '@/lib/clinical-documents/types/prescription'
import {
  applyFooterCity,
  applyHeaderAndPaper,
  applyPatientName,
} from '@/lib/clinical-documents/mappers/patient-prefill'
import {
  isPsicanaliseSchemaKind,
  normalizeClinicalSchemaConfig,
  normalizePsicanaliseSchemaConfig,
  specialtyFromSchemaKind,
  supportsClinicalPrescription,
} from '@/lib/clinical-documents/types/clinical-schema-config'
import { resolveDocumentHeader } from '@/lib/clinical-documents/mappers/document-header-resolver'
import type { ClinicalRecordPayload } from '@/lib/clinical-documents/types/clinical-record'
import type { ClinicalSpecialtyContext } from '@/lib/clinical-documents/types/specialty-context'
import { parseClinicalPayload } from '@/lib/clinical-documents/render/parse-clinical-payload'
import { createEmptyClinicalRecord, normalizeClinicalRecordPayload } from '@/lib/clinical-documents/types/clinical-record'

export type SchemaActiveView =
  | 'ficha'
  | 'files'
  | 'prescription'
  | 'prescription_manual'
  | 'declaration'
  | 'receipt'

type SessionSavedDocument = {
  id: string
  payload: Record<string, unknown>
  finalizedAt: string | null
}

const DOC_LABELS: Record<
  'prescription' | 'prescription_manual' | 'declaration' | 'receipt',
  string
> = {
  prescription: 'Receita',
  prescription_manual: 'Receita avulsa',
  declaration: 'Declaração de Comparecimento',
  receipt: 'Recibo',
}

type SessionClinicalSchemaBlockProps = {
  prontuario: PatientProntuario
  businessId: string
  bookingId: string
  businessPatientId: string | null
  professionalId: string
  patientName: string
  patientPhone: string
  contactPhoneAvailable?: boolean
  patientBirthDate?: string | null
  patientOccupation?: string | null
  patientCity?: string | null
  patientCpf?: string | null
  editorContext: ClinicalEditorContext
  sessionEnded: boolean
  accessMode: ClinicalDocumentAccessMode
  prescriptionAccess: ClinicalDocumentAccessOptions
  savedDeclaration: SessionSavedDocument | null
  savedReceipt: SessionSavedDocument | null
  linkedPrescriptionsByFichaId: Record<string, SessionSavedDocument>
  savedManualPrescription: SessionSavedDocument | null
  isActive: boolean
  activeView: SchemaActiveView | null
  onOpenView: (view: SchemaActiveView) => void
  onClose: () => void
  onDocumentsChanged: () => void
}

const actionButtonClass =
  'inline-flex cursor-pointer items-center gap-2 rounded-xl border border-outline-variant/50 bg-surface px-4 py-2.5 text-sm font-medium text-on-surface transition-colors hover:bg-surface-container disabled:cursor-not-allowed disabled:opacity-50'

export function SessionClinicalSchemaBlock({
  prontuario,
  businessId,
  bookingId,
  businessPatientId,
  professionalId,
  patientName,
  patientPhone,
  contactPhoneAvailable,
  patientBirthDate,
  patientOccupation,
  patientCity,
  patientCpf,
  editorContext,
  sessionEnded,
  accessMode,
  prescriptionAccess,
  savedDeclaration,
  savedReceipt,
  linkedPrescriptionsByFichaId,
  savedManualPrescription,
  isActive,
  activeView,
  onOpenView,
  onClose,
  onDocumentsChanged,
}: SessionClinicalSchemaBlockProps) {
  const schema = prontuario.schema
  const schemaId = schema.id
  const specialty = specialtyFromSchemaKind(schema.schema_kind)
  const schemaSupportsRx = supportsClinicalPrescription(schema.schema_kind)
  const isPsicanalise = isPsicanaliseSchemaKind(schema.schema_kind)
  const filesModule = schema.modules.find(m => m.module_type === 'files') ?? null

  const sessionFiles = useMemo((): FileEntry[] => {
    if (!filesModule) return []
    const byId = new Map<string, FileEntry>()
    const encounter = prontuario.encounters.find(e => e.bookingId === bookingId)
    for (const f of encounter?.files ?? []) {
      if (f.module_id === filesModule.id) byId.set(f.id, f)
    }
    for (const f of prontuario.files) {
      if (f.module_id !== filesModule.id) continue
      if (!f.booking_id || f.booking_id === bookingId) byId.set(f.id, f)
    }
    return [...byId.values()].sort((a, b) => b.created_at.localeCompare(a.created_at))
  }, [bookingId, filesModule, prontuario.encounters, prontuario.files])

  const documentIssuerMode = isPsicanalise
    ? normalizePsicanaliseSchemaConfig(schema.clinical_config ?? undefined).documentIssuerMode ??
      'professional'
    : normalizeClinicalSchemaConfig(schema.clinical_config ?? undefined).documentIssuerMode ??
      'professional'

  const [hasFichaRecord, setHasFichaRecord] = useState(false)
  const [fichaRecordId, setFichaRecordId] = useState<string | null>(null)
  const [fichaPayload, setFichaPayload] = useState<ClinicalRecordPayload | null>(null)
  const [serverFichaPrefetch, setServerFichaPrefetch] = useState<{
    recordId: string | null
    payload: Record<string, unknown> | null
    finalizedAt: string | null
  } | null>(null)
  const [fichaFinalizedAt, setFichaFinalizedAt] = useState<string | null>(null)
  const [fichaSessionLoaded, setFichaSessionLoaded] = useState(false)
  const [hasPrescribedRx, setHasPrescribedRx] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [isCreatingPrescription, setIsCreatingPrescription] = useState(false)

  const activeViewRef = useRef(activeView)
  activeViewRef.current = activeView

  const refreshFichaStatus = useCallback(
    async (options?: { syncPayload?: boolean }) => {
      const syncPayload = options?.syncPayload ?? activeViewRef.current !== 'ficha'
      const fichaResult = await getCachedClinicalFichaForSession(businessId, bookingId, schemaId)

      if ('error' in fichaResult) {
        setFichaSessionLoaded(true)
        return
      }

      setHasFichaRecord(Boolean(fichaResult.record))
      setFichaRecordId(fichaResult.record?.id ?? null)
      setFichaFinalizedAt(fichaResult.record?.finalizedAt ?? null)

      if (syncPayload && schemaSupportsRx) {
        if (fichaResult.record?.payload) {
          const payload = normalizeClinicalRecordPayload(
            parseClinicalPayload(
              fichaResult.record.payload as Record<string, unknown>,
              createEmptyClinicalRecord,
            ),
          )
          setFichaPayload(payload)
          setServerFichaPrefetch({
            recordId: fichaResult.record.id,
            payload: fichaResult.record.payload as Record<string, unknown>,
            finalizedAt: fichaResult.record.finalizedAt,
          })
          setHasPrescribedRx(clinicalRecordHasPrescribedRx(payload))
        } else {
          setFichaPayload(null)
          setServerFichaPrefetch(null)
          setHasPrescribedRx(false)
        }
      } else if (syncPayload) {
        setServerFichaPrefetch(
          fichaResult.record
            ? {
                recordId: fichaResult.record.id,
                payload: fichaResult.record.payload as Record<string, unknown>,
                finalizedAt: fichaResult.record.finalizedAt,
              }
            : null,
        )
      }

      setFichaSessionLoaded(true)
    },
    [businessId, bookingId, schemaId, schemaSupportsRx],
  )

  useEffect(() => {
    setFichaSessionLoaded(false)
    void refreshFichaStatus({ syncPayload: true })
  }, [refreshFichaStatus])

  const [fichaOpenPrefetch, setFichaOpenPrefetch] = useState<typeof serverFichaPrefetch | undefined>(
    undefined,
  )

  const fichaPrefetchedSession =
    isActive && activeView === 'ficha'
      ? fichaOpenPrefetch
      : fichaSessionLoaded
        ? serverFichaPrefetch
        : undefined

  const openFichaView = () => {
    setFichaOpenPrefetch(fichaSessionLoaded ? serverFichaPrefetch : null)
    onOpenView('ficha')
  }

  const handleFichaPayloadChange = useCallback((payload: ClinicalRecordPayload) => {
    setFichaPayload(payload)
    setHasPrescribedRx(clinicalRecordHasPrescribedRx(payload))
  }, [])

  const handleFichaSaved = useCallback(
    (id: string) => {
      setFichaRecordId(id)
      setHasFichaRecord(true)
      invalidateClinicalFichaSessionCache(businessId, bookingId, schemaId)
      onDocumentsChanged()
    },
    [businessId, bookingId, schemaId, onDocumentsChanged],
  )

  const prescriptionInitialPayload = useMemo(() => {
    if (!fichaPayload || !schemaSupportsRx || !clinicalRecordHasPrescribedRx(fichaPayload)) {
      return null
    }
    const header = resolveDocumentHeader(
      documentIssuerMode,
      editorContext.professionalHeader,
      editorContext.clinicHeader,
    )
    return applyFooterCity(
      applyPatientName(
        applyHeaderAndPaper(
          mapFichaToPrescription(fichaPayload),
          header,
          editorContext.defaultPaperSize,
        ),
        patientName,
      ),
      editorContext.clinicCity,
    )
  }, [documentIssuerMode, editorContext, fichaPayload, patientName, schemaSupportsRx])

  const savedLinkedPrescription = fichaRecordId
    ? (linkedPrescriptionsByFichaId[fichaRecordId] ?? null)
    : null

  const resolvedLinkedPrescriptionPayload = useMemo(() => {
    if (!schemaSupportsRx) return null
    if (savedLinkedPrescription?.payload) {
      const normalized = normalizePrescriptionPayload(savedLinkedPrescription.payload)
      if (!savedLinkedPrescription.finalizedAt && fichaPayload) {
        return mergePrescriptionFromFicha(normalized, fichaPayload)
      }
      return normalized
    }
    return prescriptionInitialPayload
  }, [
    fichaPayload,
    prescriptionInitialPayload,
    savedLinkedPrescription,
    schemaSupportsRx,
  ])

  const resolvedManualPrescriptionPayload = useMemo(() => {
    if (!schemaSupportsRx) return null
    if (savedManualPrescription?.payload) {
      return normalizePrescriptionPayload(savedManualPrescription.payload)
    }
    const header = resolveDocumentHeader(
      documentIssuerMode,
      editorContext.professionalHeader,
      editorContext.clinicHeader,
    )
    return applyFooterCity(
      applyPatientName(
        applyHeaderAndPaper(
          createEmptyPrescription(),
          header,
          editorContext.defaultPaperSize,
        ),
        patientName,
      ),
      editorContext.clinicCity,
    )
  }, [
    documentIssuerMode,
    editorContext,
    patientName,
    savedManualPrescription,
    schemaSupportsRx,
  ])

  const handleOpenLinkedPrescription = async () => {
    setActionError(null)
    if (!sessionEnded && !hasPrescribedRx && !savedLinkedPrescription) return

    if (!savedLinkedPrescription && fichaRecordId) {
      setIsCreatingPrescription(true)
      try {
        const result = await createPrescriptionFromFicha(fichaRecordId)
        if (result.error) {
          setActionError(result.error)
          return
        }
        await refreshFichaStatus()
        onDocumentsChanged()
      } finally {
        setIsCreatingPrescription(false)
      }
    } else if (!savedLinkedPrescription && !fichaRecordId && hasPrescribedRx) {
      setActionError(
        'Aguarde a ficha clínica ser salva (ou clique em Salvar em um módulo) antes de gerar a receita.',
      )
      return
    }

    onOpenView('prescription')
  }

  const handleOpenManualPrescription = () => {
    setActionError(null)
    onOpenView('prescription_manual')
  }

  const canOpenPrescription =
    schemaSupportsRx &&
    canCreateClinicalDocumentType(accessMode, 'prescription', prescriptionAccess)
  const canOpenDeclaration = canCreateClinicalDocumentType(accessMode, 'declaration')
  const canOpenReceipt = canCreateClinicalDocumentType(accessMode, 'receipt')
  const hasLinkedPrescriptionContent = Boolean(
    resolvedLinkedPrescriptionPayload || savedLinkedPrescription,
  )
  const hasManualPrescriptionContent = Boolean(resolvedManualPrescriptionPayload)

  const modelLabel = isPsicanalise ? 'Psicanálise' : 'Optometrista'

  if (!specialty) return null

  if (isActive && activeView !== null) {
    const viewTitle =
      activeView === 'ficha'
        ? sessionEnded || fichaFinalizedAt
          ? `Ficha — ${schema.name}`
          : hasFichaRecord
            ? `Continuar ficha — ${schema.name}`
            : `Nova ficha — ${schema.name}`
        : activeView === 'files'
          ? `Arquivos — ${schema.name}`
          : sessionEnded ||
              (activeView === 'declaration'
                ? savedDeclaration
                : activeView === 'receipt'
                  ? savedReceipt
                  : activeView === 'prescription_manual'
                    ? savedManualPrescription
                    : savedLinkedPrescription)
            ? `Ver ${DOC_LABELS[activeView].toLowerCase()} — ${modelLabel}`
            : `Nova ${DOC_LABELS[activeView].toLowerCase()} — ${modelLabel}`

    return (
      <div className="space-y-4 rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => {
              onClose()
              setFichaOpenPrefetch(undefined)
              void refreshFichaStatus({ syncPayload: true })
            }}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-medium text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface"
          >
            <ArrowLeft className="h-4 w-4" />
            Voltar
          </button>
          <p className="text-sm font-semibold text-on-surface">{viewTitle}</p>
        </div>

        {activeView === 'ficha' ? (
          <ClinicalProntuarioFichaPanel
            schema={schema}
            businessId={businessId}
            bookingId={bookingId}
            businessPatientId={businessPatientId}
            professionalId={professionalId}
            editorContext={editorContext}
            patient={{
              fullName: patientName,
              birthDate: patientBirthDate,
              phone: patientPhone,
              occupation: patientOccupation,
              cpf: patientCpf,
              city: patientCity,
            }}
            readOnly={sessionEnded || Boolean(fichaFinalizedAt)}
            hideDocumentActions
            prefetchedSession={fichaPrefetchedSession}
            onPayloadChange={schemaSupportsRx ? handleFichaPayloadChange : undefined}
            onSaved={handleFichaSaved}
          />
        ) : null}

        {activeView === 'files' && filesModule ? (
          <FilesModule
            module={filesModule}
            schemaId={schema.id}
            patientPhone={patientPhone}
            patientName={patientName}
            businessId={businessId}
            initialFiles={sessionFiles}
            bookingId={bookingId}
            businessPatientId={businessPatientId}
            contactPhoneAvailable={contactPhoneAvailable}
            readOnly={false}
          />
        ) : null}

        {activeView === 'files' && !filesModule ? (
          <p className="text-sm text-on-surface-variant">
            O módulo de arquivos ainda não está disponível nesta ficha. Atualize a página ou
            contate o suporte.
          </p>
        ) : null}

        {activeView === 'declaration' ? (
          <ClinicalDocumentEditor
            businessId={businessId}
            businessPatientId={businessPatientId!}
            professionalId={professionalId}
            bookingId={bookingId}
            documentType="declaration"
            editorContext={editorContext}
            patientName={patientName}
            specialtyContext={specialty}
            documentIssuerMode={documentIssuerMode}
            initialDocumentId={savedDeclaration?.id ?? null}
            initialPayload={savedDeclaration?.payload ?? null}
            readOnly={!canOpenDeclaration || Boolean(savedDeclaration?.id)}
          />
        ) : null}

        {activeView === 'prescription' && hasLinkedPrescriptionContent ? (
          <ClinicalDocumentEditor
            key={savedLinkedPrescription?.id ?? `prescription-linked-${schemaId}`}
            businessId={businessId}
            businessPatientId={businessPatientId!}
            professionalId={professionalId}
            bookingId={bookingId}
            documentType="prescription"
            editorContext={editorContext}
            patientName={patientName}
            sourceFichaId={fichaRecordId}
            documentIssuerMode={documentIssuerMode}
            initialDocumentId={savedLinkedPrescription?.id ?? null}
            initialPayload={
              resolvedLinkedPrescriptionPayload as unknown as Record<string, unknown> | null
            }
            initialFinalizedAt={savedLinkedPrescription?.finalizedAt ?? null}
            readOnly={
              sessionEnded ||
              Boolean(savedLinkedPrescription?.finalizedAt) ||
              !canOpenPrescription
            }
            rxFieldsLocked
          />
        ) : activeView === 'prescription' ? (
          <p className="text-sm text-on-surface-variant">
            Nenhuma receita vinculada neste atendimento para esta ficha. Preencha a RX final.
          </p>
        ) : null}

        {activeView === 'prescription_manual' && hasManualPrescriptionContent ? (
          <ClinicalDocumentEditor
            key={savedManualPrescription?.id ?? `prescription-manual-${schemaId}`}
            businessId={businessId}
            businessPatientId={businessPatientId!}
            professionalId={professionalId}
            bookingId={bookingId}
            documentType="prescription"
            editorContext={editorContext}
            patientName={patientName}
            sourceFichaId={null}
            documentIssuerMode={documentIssuerMode}
            initialDocumentId={savedManualPrescription?.id ?? null}
            initialPayload={
              resolvedManualPrescriptionPayload as unknown as Record<string, unknown> | null
            }
            initialFinalizedAt={savedManualPrescription?.finalizedAt ?? null}
            readOnly={
              sessionEnded ||
              Boolean(savedManualPrescription?.finalizedAt) ||
              !canOpenPrescription
            }
          />
        ) : activeView === 'prescription_manual' ? (
          <p className="text-sm text-on-surface-variant">
            Não foi possível abrir a receita avulsa.
          </p>
        ) : null}

        {activeView === 'receipt' ? (
          <ClinicalDocumentEditor
            businessId={businessId}
            businessPatientId={businessPatientId!}
            professionalId={professionalId}
            bookingId={bookingId}
            documentType="receipt"
            editorContext={editorContext}
            patientName={patientName}
            patientCpf={patientCpf}
            documentIssuerMode={documentIssuerMode}
            initialDocumentId={savedReceipt?.id ?? null}
            initialPayload={savedReceipt?.payload ?? null}
            readOnly={!canOpenReceipt}
          />
        ) : null}

        {actionError ? (
          <p className="text-sm text-error" role="alert">
            {actionError}
          </p>
        ) : null}
      </div>
    )
  }

  if (!fichaSessionLoaded) {
    return (
      <div
        className="rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-4 sm:p-5"
        aria-busy="true"
      >
        <div className="mb-3 h-4 w-48 animate-pulse rounded bg-surface-container-highest" />
        <div className="flex flex-wrap gap-2">
          <div className="h-10 w-36 animate-pulse rounded-xl bg-surface-container-highest" />
          <div className="h-10 w-32 animate-pulse rounded-xl bg-surface-container-highest" />
        </div>
      </div>
    )
  }

  return (
    <div className="rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-4 sm:p-5">
      <div className="mb-4 flex items-start gap-3">
        <span
          className="mt-0.5 inline-block h-3 w-3 shrink-0 rounded-full"
          style={{ backgroundColor: schema.color }}
          aria-hidden
        />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-on-surface">{schema.name}</p>
          <p className="text-xs text-on-surface-variant">{modelLabel}</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {(!sessionEnded || hasFichaRecord) ? (
          <button type="button" onClick={openFichaView} className={actionButtonClass}>
            <ClipboardList className="h-4 w-4 text-primary" />
            {sessionEnded || fichaFinalizedAt
              ? 'Ver ficha'
              : hasFichaRecord
                ? 'Continuar ficha'
                : 'Gerar ficha'}
          </button>
        ) : null}

        {canOpenPrescription ? (
          <button
            type="button"
            onClick={() => void handleOpenLinkedPrescription()}
            disabled={
              isCreatingPrescription ||
              (!sessionEnded && !hasPrescribedRx && !savedLinkedPrescription)
            }
            title={
              sessionEnded || hasPrescribedRx || savedLinkedPrescription
                ? undefined
                : 'Preencha o grau prescrito (RX final) na ficha antes de gerar a receita.'
            }
            className={`${actionButtonClass} border-sky-300/70 bg-sky-50 text-sky-950 hover:bg-sky-100`}
          >
            <Pill className="h-4 w-4 text-sky-700" />
            {sessionEnded ? 'Ver receita' : 'Receita (ficha)'}
          </button>
        ) : null}

        {canOpenPrescription ? (
          <button
            type="button"
            onClick={handleOpenManualPrescription}
            className={`${actionButtonClass} border-indigo-300/70 bg-indigo-50 text-indigo-950 hover:bg-indigo-100`}
          >
            <Pill className="h-4 w-4 text-indigo-700" />
            {sessionEnded || savedManualPrescription
              ? 'Ver receita avulsa'
              : 'Receita avulsa'}
          </button>
        ) : null}

        {canOpenDeclaration ? (
          <button
            type="button"
            onClick={() => onOpenView('declaration')}
            className={actionButtonClass}
          >
            <ScrollText className="h-4 w-4 text-primary" />
            {sessionEnded || savedDeclaration ? 'Ver declaração' : 'Gerar declaração'}
          </button>
        ) : null}

        {canOpenReceipt ? (
          <button
            type="button"
            onClick={() => onOpenView('receipt')}
            className={actionButtonClass}
          >
            <Receipt className="h-4 w-4 text-primary" />
            {sessionEnded || savedReceipt ? 'Ver recibo' : 'Gerar recibo'}
          </button>
        ) : null}

        <button
          type="button"
          onClick={() => onOpenView('files')}
          className={actionButtonClass}
        >
          <Paperclip className="h-4 w-4 text-primary" />
          {sessionEnded
            ? sessionFiles.length > 0
              ? `Ver arquivos (${sessionFiles.length})`
              : 'Ver arquivos'
            : sessionFiles.length > 0
              ? `Arquivos (${sessionFiles.length})`
              : 'Arquivos'}
        </button>
      </div>

      {canOpenPrescription && schemaSupportsRx && !sessionEnded && !hasPrescribedRx ? (
        <p className="mt-3 text-xs text-on-surface-variant">
          A receita desta ficha fica disponível após informar o grau prescrito (RX final).
        </p>
      ) : null}
    </div>
  )
}
