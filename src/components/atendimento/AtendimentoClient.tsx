'use client'

import { useCallback, useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from 'react'
import { useRouter } from 'next/navigation'
import type { BookingRequest } from '@/lib/actions/booking-request'
import { startSession, endSessionAndMarkDone, pauseSession, assumeSessionControl, concludePreAttendance, touchSessionController } from '@/lib/actions/booking-request'
import { AttendanceLiveGuard } from '@/components/atendimento/AttendanceLiveGuard'
import { publishAttendanceLiveEvent } from '@/lib/booking/attendance-live-broadcast'
import { clientKeyFromBooking, patientWorkspaceUrl } from '@/lib/patients/patient-workspace-url'
import {
  formatElapsedClockLabel,
  isBookingPreAttendanceReady,
  sessionElapsedSeconds,
} from '@/lib/booking/booking-waiting-state'
import { toast } from '@/lib/toast'
import { flushClinicalAutosaves } from '@/lib/clinical-documents/clinical-autosave-flush'
import { AssumeSessionControl } from '@/components/atendimento/AssumeSessionControl'
import type { FileEntry, PatientProntuario } from '@/lib/actions/prontuario'
import type { ClinicalEditorContext } from '@/lib/actions/clinical-editor-context'
import type { CheckoutReturnReminderOptions } from '@/lib/actions/return-reminders'
import { listClinicalDocumentsForBooking } from '@/lib/actions/clinical-documents'
import { listClinicalFichaForBooking } from '@/lib/actions/clinical-ficha'
import {
  buildClinicalVersionChain,
  type ClinicalVersionEntry,
} from '@/lib/clinical-documents/clinical-version-chain'
import { ClinicalVersionHistory } from '@/components/clinical-documents/ClinicalVersionHistory'
import {
  resolveClinicalDocumentAccessMode,
  canCreateClinicalDocumentType,
  canEditClinicalDocumentType,
  canEditClinicalFicha,
  canEndAttendanceSession,
} from '@/lib/clinical-documents/clinical-document-access'
import {
  isClinicalSchemaKind,
  normalizeClinicalSchemaConfig,
  normalizePsicanaliseSchemaConfig,
  isPsicanaliseSchemaKind,
  specialtyFromSchemaKind,
  supportsClinicalPrescription,
} from '@/lib/clinical-documents/types/clinical-schema-config'
import type { ClinicalDocumentType } from '@/lib/clinical-documents/types/specialty-context'
import { ClinicalProntuarioFichaPanel } from '@/components/clinical-documents/ClinicalProntuarioFichaPanel'
import { ClinicalFichaExportHeaderProvider } from '@/components/clinical-documents/ClinicalFichaExportHeaderSlot'
import { ClinicalDocumentEditor } from '@/components/clinical-documents/ClinicalDocumentEditor'
import { FilesModule } from '@/components/prontuario/modules/FilesModule'
import { ProntuarioPanel } from '@/app/(dashboard)/p/dashboard/session/ProntuarioPanel'
import {
  FinalizeConsultationBillingModal,
  type FinalizeConsultationSubmitPayload,
} from '@/components/FinalizeConsultationBillingModal'
import { ConsultationPaymentModal } from '@/components/ConsultationPaymentModal'
import {
  BILLING_STATUS_SUMMARY_LABELS,
  billingStatusSummary,
  canSaveConsultationBilling,
  inputToConsultationBilling,
} from '@/lib/consultation-billing'
import { AtendimentoShell, type AutosaveUiStatus } from '@/components/atendimento/AtendimentoShell'
import { StartAttendanceConfirm } from '@/components/atendimento/StartAttendanceConfirm'
import { shouldConfirmAttendanceStart } from '@/lib/booking/attendance-start-confirm'
import {
  AtendimentoMobileBottomNav,
  type AtendimentoBottomNavItem,
} from '@/components/atendimento/AtendimentoMobileBottomNav'
import {
  LauncherTile,
  SectionHeading,
  launcherIcons,
  type TileStatus,
} from '@/components/atendimento/AtendimentoLauncherTiles'
import {
  AtendimentoHistoryView,
  type AtendimentoHistoryViewHandle,
} from '@/components/atendimento/AtendimentoHistoryView'
import { AtendimentoSchemaGroup } from '@/components/atendimento/AtendimentoSchemaGroup'
import {
  mapFichaToPrescription,
  mergePrescriptionFromFicha,
} from '@/lib/clinical-documents/mappers/ficha-to-prescription'
import {
  applyFooterCity,
  applyHeaderAndPaper,
  applyPatientName,
} from '@/lib/clinical-documents/mappers/patient-prefill'
import { resolveDocumentHeader } from '@/lib/clinical-documents/mappers/document-header-resolver'
import {
  createEmptyClinicalRecord,
  normalizeClinicalRecordPayload,
  type ClinicalRecordPayload,
} from '@/lib/clinical-documents/types/clinical-record'
import { parseClinicalPayload } from '@/lib/clinical-documents/render/parse-clinical-payload'
import { clinicalRecordHasPrescribedRx } from '@/lib/clinical-documents/clinical-record-has-prescribed-rx'
import { normalizePrescriptionPayload, createEmptyPrescription } from '@/lib/clinical-documents/types/prescription'
import {
  isOpticalResponsibilityDeclaration,
  type DeclarationVariant,
} from '@/lib/clinical-documents/types/declaration'

type AtendimentoView =
  | { kind: 'launcher' }
  | { kind: 'ficha'; schemaId: string }
  | {
      kind: 'document'
      documentType: ClinicalDocumentType
      schemaId: string
      declarationVariant?: DeclarationVariant
      prescriptionKind?: 'linked' | 'manual'
    }
  | { kind: 'files'; schemaId: string }
  | { kind: 'modular'; schemaId: string }
  | { kind: 'historico' }

function atendimentoViewScrollKey(view: AtendimentoView): string {
  switch (view.kind) {
    case 'launcher':
      return 'launcher'
    case 'ficha':
      return `ficha:${view.schemaId}`
    case 'files':
      return `files:${view.schemaId}`
    case 'modular':
      return `modular:${view.schemaId}`
    case 'historico':
      return 'historico'
    case 'document':
      return [
        'document',
        view.documentType,
        view.schemaId,
        view.prescriptionKind ?? '',
        view.declarationVariant ?? '',
      ].join(':')
    default: {
      const _exhaustive: never = view
      return _exhaustive
    }
  }
}

type SavedDoc = {
  /** Versão mais recente (exibição / PDF). */
  id: string
  /** Registro raiz — alvo de novos adendos e vínculo source_ficha. */
  rootId: string
  parentId: string | null
  payload: Record<string, unknown>
  finalizedAt: string | null
  sourceFichaId?: string | null
  updatedAt: string
  addendumReason: string | null
  versions: ClinicalVersionEntry[]
}

type FichaMetaEntry = {
  /** Id da ficha raiz (vínculo com receita da ficha). */
  id: string | null
  /** Versão mais recente para abrir/visualizar. */
  currentId: string | null
  finalizedAt: string | null
  payload: ClinicalRecordPayload | null
  versions: ClinicalVersionEntry[]
}

type FichaMetaMap = Record<string, FichaMetaEntry>

const EMPTY_FICHA_META: FichaMetaEntry = {
  id: null,
  currentId: null,
  finalizedAt: null,
  payload: null,
  versions: [],
}

type AtendimentoClientProps = {
  request: BookingRequest
  sessionProfessionalId: string | null
  prontuarios: PatientProntuario[]
  businessId: string
  returnReminderOptions: CheckoutReturnReminderOptions
  clinicalEditorContext: ClinicalEditorContext | null
  patientBirthDate?: string | null
  patientOccupation?: string | null
  patientCity?: string | null
  patientCpf?: string | null
  canUseClinicalPrescription?: boolean
  isSecretariado?: boolean
  /** Auth user id do operador atual (soft-lock / Assumir). */
  callerUserId?: string | null
}

/** Timer isolado — evita re-render da ficha inteira a cada segundo. Tempo útil (exclui pausas). */
function AtendimentoElapsedClock({
  startedAt,
  endedAt,
  pausedAt,
  pauseAccumulatedSeconds,
}: {
  startedAt: string | null
  endedAt: string | null
  pausedAt: string | null
  pauseAccumulatedSeconds: number
}) {
  const compute = useCallback(
    () =>
      formatElapsedClockLabel(
        sessionElapsedSeconds({
          startedAt,
          endedAt,
          pausedAt,
          pauseAccumulatedSeconds,
        }),
      ),
    [startedAt, endedAt, pausedAt, pauseAccumulatedSeconds],
  )

  const [label, setLabel] = useState(compute)

  useEffect(() => {
    setLabel(compute())
    if (!startedAt || endedAt || pausedAt) return
    const id = window.setInterval(() => {
      setLabel(compute())
    }, 1000)
    return () => window.clearInterval(id)
  }, [startedAt, endedAt, pausedAt, compute])

  return <span className="font-mono tabular-nums">{label}</span>
}

function docStatus(doc: SavedDoc | null): TileStatus {
  if (!doc) return 'empty'
  if (doc.finalizedAt) return 'locked'
  return 'draft'
}

function fichaTileStatus(meta: FichaMetaEntry | undefined): TileStatus {
  if (meta?.finalizedAt) return 'locked'
  if (meta?.id) return 'draft'
  return 'empty'
}

function fichaStatusLabel(status: TileStatus): string {
  if (status === 'empty') return 'Não iniciada'
  if (status === 'draft') return 'Rascunho'
  return 'Finalizada'
}

function emptyOrReadyLabel(
  status: TileStatus,
  emptyLabel: string,
  readyLabel: string,
): string {
  if (status === 'empty') return emptyLabel
  if (status === 'locked') return readyLabel
  return 'Rascunho'
}

function issuerModeFromSchema(schema: PatientProntuario['schema']) {
  if (isPsicanaliseSchemaKind(schema.schema_kind)) {
    return (
      normalizePsicanaliseSchemaConfig(schema.clinical_config ?? undefined).documentIssuerMode ??
      'professional'
    )
  }
  return (
    normalizeClinicalSchemaConfig(schema.clinical_config ?? undefined).documentIssuerMode ??
    'professional'
  )
}

function sessionFilesForProntuario(
  prontuario: PatientProntuario,
  bookingId: string,
): { module: PatientProntuario['schema']['modules'][number] | null; files: FileEntry[] } {
  const module = prontuario.schema.modules.find(m => m.module_type === 'files') ?? null
  if (!module) return { module: null, files: [] }

  const byId = new Map<string, FileEntry>()
  const encounter = prontuario.encounters.find(e => e.bookingId === bookingId)
  for (const f of encounter?.files ?? []) {
    if (f.module_id === module.id) byId.set(f.id, f)
  }
  for (const f of prontuario.files) {
    if (f.module_id !== module.id) continue
    if (!f.booking_id || f.booking_id === bookingId) byId.set(f.id, f)
  }
  return {
    module,
    files: [...byId.values()].sort((a, b) => b.created_at.localeCompare(a.created_at)),
  }
}

type QuickDocTone =
  | 'ficha'
  | 'receita'
  | 'receita_avulsa'
  | 'comparecimento'
  | 'termo'
  | 'recibo'
  | 'arquivos'

const QUICK_DOC_TONES: Record<
  QuickDocTone,
  { idle: string; active: string; readyDot: string }
> = {
  ficha: {
    idle: 'bg-surface-container text-primary hover:bg-surface-container-high',
    active: 'bg-primary text-on-primary shadow-sm',
    readyDot: 'bg-secondary-container',
  },
  receita: {
    idle: 'border border-primary bg-surface-container-lowest text-primary hover:bg-surface-container-low',
    active: 'bg-primary text-on-primary shadow-sm',
    readyDot: 'bg-secondary-container',
  },
  receita_avulsa: {
    idle: 'bg-surface-container text-primary hover:bg-surface-container-high',
    active: 'bg-primary text-on-primary shadow-sm',
    readyDot: 'bg-secondary-container',
  },
  comparecimento: {
    idle: 'bg-surface-container text-primary hover:bg-surface-container-high',
    active: 'bg-primary text-on-primary shadow-sm',
    readyDot: 'bg-secondary-container',
  },
  termo: {
    idle: 'border border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 dark:border-amber-800/50 dark:bg-amber-950/40 dark:text-amber-200 dark:hover:bg-amber-900/50',
    active: 'bg-amber-700 text-white dark:bg-amber-600',
    readyDot: 'bg-amber-400',
  },
  recibo: {
    idle: 'border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800/50 dark:bg-emerald-950/40 dark:text-emerald-200 dark:hover:bg-emerald-900/50',
    active: 'bg-emerald-700 text-white dark:bg-emerald-600',
    readyDot: 'bg-emerald-400',
  },
  arquivos: {
    idle: 'bg-surface-container text-on-surface hover:bg-surface-container-high',
    active: 'bg-primary text-on-primary shadow-sm',
    readyDot: 'bg-outline',
  },
}

function QuickDocChip({
  label,
  shortLabel,
  icon,
  active,
  disabled,
  status,
  tone = 'ficha',
  onClick,
}: {
  label: string
  /** Rótulo curto no mobile (ex.: "Cmp." para Comparecimento). */
  shortLabel?: string
  icon: ReactNode
  active?: boolean
  disabled?: boolean
  status?: TileStatus
  tone?: QuickDocTone
  onClick: () => void
}) {
  const colors = QUICK_DOC_TONES[tone]

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold tracking-wide transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
        active ? colors.active : colors.idle
      }`}
    >
      <span className="[&>svg]:h-4 [&>svg]:w-4" aria-hidden>
        {icon}
      </span>
      {shortLabel ? (
        <>
          <span className="sm:hidden">{shortLabel}</span>
          <span className="hidden sm:inline">{label}</span>
        </>
      ) : (
        label
      )}
      {status === 'draft' ? (
        <span className="ml-0.5 h-2 w-2 rounded-full bg-amber-400" aria-label="Rascunho" />
      ) : status === 'locked' || status === 'ready' ? (
        <span
          className={`ml-0.5 h-2 w-2 rounded-full ${
            active ? 'bg-secondary-container' : colors.readyDot
          }`}
          aria-label="Pronta"
        />
      ) : null}
    </button>
  )
}

export function AtendimentoClient({
  request,
  sessionProfessionalId,
  prontuarios,
  businessId,
  returnReminderOptions,
  clinicalEditorContext,
  patientBirthDate,
  patientOccupation,
  patientCity,
  patientCpf,
  canUseClinicalPrescription = false,
  isSecretariado = false,
  callerUserId = null,
}: AtendimentoClientProps) {
  const router = useRouter()
  const [endedAtOptimistic, setEndedAtOptimistic] = useState<string | null>(null)
  const [pausedAtOptimistic, setPausedAtOptimistic] = useState<string | null | undefined>(
    undefined,
  )
  const sessionEndedAt = request.session_ended_at ?? endedAtOptimistic
  const sessionEnded = Boolean(sessionEndedAt)
  const sessionPausedAt =
    pausedAtOptimistic !== undefined ? pausedAtOptimistic : (request.session_paused_at ?? null)
  const sessionPaused = Boolean(sessionPausedAt) && !sessionEnded
  const sessionRunning =
    Boolean(request.session_started_at) && !sessionEnded && !sessionPaused
  const pauseAccumulatedSeconds = request.session_pause_accumulated_seconds ?? 0
  const prescriptionAccess = { canUseClinicalPrescription }

  const clinicalProntuarios = useMemo(
    () =>
      prontuarios.filter(
        (p) => isClinicalSchemaKind(p.schema.schema_kind) && !p.schema.deleted_at,
      ),
    [prontuarios],
  )
  const modularProntuarios = useMemo(
    () =>
      prontuarios.filter(
        (p) => !isClinicalSchemaKind(p.schema.schema_kind) && !p.schema.deleted_at,
      ),
    [prontuarios],
  )

  const [view, setView] = useState<AtendimentoView>({ kind: 'launcher' })
  const [startError, setStartError] = useState<string | null>(null)
  const [isStarting, startStartTransition] = useTransition()
  const [showEndModal, setShowEndModal] = useState(false)
  const [showPaymentModal, setShowPaymentModal] = useState(false)
  const [liveRequest, setLiveRequest] = useState(request)
  const [isPausing, startPauseTransition] = useTransition()
  const [isConcludingPre, startConcludePreTransition] = useTransition()
  const [isAssuming, startAssumeTransition] = useTransition()
  const [assumeError, setAssumeError] = useState<string | null>(null)
  const [preReadyOptimistic, setPreReadyOptimistic] = useState<string | null | undefined>(
    undefined,
  )
  const [controllerUserIdOptimistic, setControllerUserIdOptimistic] = useState<
    string | null | undefined
  >(undefined)
  const preReadyAt =
    preReadyOptimistic !== undefined
      ? preReadyOptimistic
      : (liveRequest.pre_attendance_ready_at ?? request.pre_attendance_ready_at ?? null)
  const sessionPreReady = isBookingPreAttendanceReady({
    session_started_at: request.session_started_at,
    session_ended_at: sessionEndedAt,
    session_paused_at: sessionPausedAt,
    pre_attendance_ready_at: preReadyAt,
  })
  const controllerUserId =
    controllerUserIdOptimistic !== undefined
      ? controllerUserIdOptimistic
      : (liveRequest.session_controller_user_id ?? request.session_controller_user_id ?? null)
  /** Soft-lock: outro operador é controller da sessão ativa. */
  const softLockHeldByOther =
    sessionRunning &&
    Boolean(callerUserId) &&
    Boolean(controllerUserId) &&
    controllerUserId !== callerUserId
  const awaitingAssumeControl =
    Boolean(request.session_started_at) &&
    !sessionEnded &&
    request.status !== 'done' &&
    (Boolean(sessionPausedAt) || softLockHeldByOther)
  const accessMode = resolveClinicalDocumentAccessMode(
    isSecretariado,
    sessionEnded || softLockHeldByOther,
  )
  const canEndSession = canEndAttendanceSession(accessMode) && !sessionEnded && !softLockHeldByOther
  const [autosaveStatus, setAutosaveStatus] = useState<AutosaveUiStatus>('idle')
  const [autosaveAt, setAutosaveAt] = useState<string | null>(null)

  const [linkedPrescriptionByFichaId, setLinkedPrescriptionByFichaId] = useState<
    Record<string, SavedDoc>
  >({})
  const [manualPrescription, setManualPrescription] = useState<SavedDoc | null>(null)
  const [receipt, setReceipt] = useState<SavedDoc | null>(null)
  const [declaration, setDeclaration] = useState<SavedDoc | null>(null)
  const [opticalTerm, setOpticalTerm] = useState<SavedDoc | null>(null)
  const [fichaMetaBySchema, setFichaMetaBySchema] = useState<FichaMetaMap>({})
  const [docsLoaded, setDocsLoaded] = useState(false)
  const [fichaHeaderActions, setFichaHeaderActions] = useState<ReactNode>(null)
  const [historyPreviewTitle, setHistoryPreviewTitle] = useState<string | null>(null)
  const historyViewRef = useRef<AtendimentoHistoryViewHandle>(null)
  const [expandedGroupIds, setExpandedGroupIds] = useState<Record<string, boolean>>({})

  const handleHistoryPreviewChange = useCallback((preview: { title: string } | null) => {
    setHistoryPreviewTitle(preview?.title ?? null)
  }, [])

  useEffect(() => {
    setLiveRequest(request)
    if (request.session_ended_at) setEndedAtOptimistic(null)
    if (request.session_paused_at == null) setPausedAtOptimistic(undefined)
    if (request.pre_attendance_ready_at == null) setPreReadyOptimistic(undefined)
    setControllerUserIdOptimistic(undefined)
  }, [request])

  /** Heartbeat do soft-lock enquanto este operador controla a sessão ativa. */
  useEffect(() => {
    if (!sessionRunning || !callerUserId) return
    if (controllerUserId && controllerUserId !== callerUserId) return
    const tick = () => {
      void touchSessionController(request.id)
    }
    tick()
    const id = window.setInterval(tick, 30_000)
    return () => window.clearInterval(id)
  }, [sessionRunning, callerUserId, controllerUserId, request.id])

  function exitToPatientWorkspace() {
    router.push(
      patientWorkspaceUrl({
        clientKey: clientKeyFromBooking(request),
        bookingId: request.id,
      }),
    )
  }

  function handleAssumeControl() {
    if (isAssuming) return
    setAssumeError(null)
    startAssumeTransition(async () => {
      const res = await assumeSessionControl(request.id)
      if (res.error) {
        setAssumeError(res.error)
        return
      }
      setPausedAtOptimistic(null)
      setPreReadyOptimistic(null)
      if (callerUserId) setControllerUserIdOptimistic(callerUserId)
      setLiveRequest((prev) => ({
        ...prev,
        session_paused_at: null,
        pre_attendance_ready_at: null,
        session_controller_user_id: callerUserId,
      }))
      publishAttendanceLiveEvent({ type: 'resumed', bookingId: request.id })
      router.refresh()
    })
  }

  function handlePauseSession() {
    if (isPausing || sessionEnded || !sessionRunning) return
    startPauseTransition(async () => {
      await flushClinicalAutosaves()
      const res = await pauseSession(request.id)
      if (res.error) {
        toast.error(res.error)
        return
      }
      const pausedAt = new Date().toISOString()
      setPausedAtOptimistic(pausedAt)
      setPreReadyOptimistic(null)
      setLiveRequest((prev) => ({
        ...prev,
        session_paused_at: pausedAt,
        pre_attendance_ready_at: null,
      }))
      publishAttendanceLiveEvent({ type: 'paused', bookingId: request.id })
      exitToPatientWorkspace()
    })
  }

  function handleConcludePreAttendance() {
    if (isConcludingPre || sessionEnded || !sessionRunning) return
    startConcludePreTransition(async () => {
      await flushClinicalAutosaves()
      const res = await concludePreAttendance(request.id)
      if (res.error) {
        toast.error(res.error)
        return
      }
      const now = new Date().toISOString()
      setPausedAtOptimistic(now)
      setPreReadyOptimistic(now)
      setLiveRequest((prev) => ({
        ...prev,
        session_paused_at: now,
        pre_attendance_ready_at: now,
      }))
      publishAttendanceLiveEvent({ type: 'paused', bookingId: request.id })
      toast.success('Pré-atendimento concluído.')
      exitToPatientWorkspace()
    })
  }

  const toggleGroup = useCallback((schemaId: string) => {
    setExpandedGroupIds((prev) => ({
      ...prev,
      [schemaId]: !(prev[schemaId] ?? true),
    }))
  }, [])

  const canReceivePayment = canSaveConsultationBilling(liveRequest.status)
  const billingSummary = billingStatusSummary(liveRequest)
  const receiveTileStatus: TileStatus =
    billingSummary === 'charged' ? 'ready' : billingSummary === 'not_charged' ? 'draft' : 'empty'

  const refreshDocs = useCallback(async () => {
    if (!sessionProfessionalId) {
      setDocsLoaded(true)
      return
    }

    const toVersionable = (doc: {
      id: string
      parentId: string | null
      payload: Record<string, unknown>
      finalizedAt: string | null
      updatedAt: string
    }) => ({
      id: doc.id,
      parentId: doc.parentId ?? null,
      payload: doc.payload,
      finalizedAt: doc.finalizedAt,
      updatedAt: doc.updatedAt,
    })

    const toSavedDoc = (
      root: {
        id: string
        parentId: string | null
        payload: Record<string, unknown>
        finalizedAt: string | null
        updatedAt: string
        sourceFichaId?: string | null
      },
      addenda: ReturnType<typeof toVersionable>[],
    ): SavedDoc => {
      const { versions, latest } = buildClinicalVersionChain(toVersionable(root), addenda)
      return {
        id: latest.id,
        rootId: root.id,
        parentId: latest.parentId,
        payload: latest.payload,
        finalizedAt: latest.finalizedAt,
        sourceFichaId: root.sourceFichaId,
        updatedAt: latest.updatedAt,
        addendumReason: latest.addendumReason,
        versions,
      }
    }

    const [docsResult, fichasResult] = await Promise.all([
      listClinicalDocumentsForBooking(request.id),
      clinicalProntuarios.length > 0
        ? listClinicalFichaForBooking(request.id)
        : Promise.resolve({ records: [] as Array<{
            id: string
            schemaId: string
            parentId: string | null
            payload: Record<string, unknown>
            finalizedAt: string | null
            updatedAt: string
          }> }),
    ])

    if (!('error' in docsResult)) {
      const linked: Record<string, SavedDoc> = {}
      let manual: SavedDoc | null = null
      let rc: SavedDoc | null = null
      let dc: SavedDoc | null = null
      let termo: SavedDoc | null = null

      const prescriptions = docsResult.documents.filter((d) => d.documentType === 'prescription')
      const rxRoots = prescriptions.filter((d) => !d.parentId)
      const rxAddenda = prescriptions
        .filter((d) => d.parentId)
        .map((d) =>
          toVersionable({
            id: d.id,
            parentId: d.parentId,
            payload: d.payload as Record<string, unknown>,
            finalizedAt: d.finalizedAt,
            updatedAt: d.updatedAt,
          }),
        )

      for (const root of rxRoots) {
        const saved = toSavedDoc(
          {
            id: root.id,
            parentId: null,
            payload: root.payload as Record<string, unknown>,
            finalizedAt: root.finalizedAt,
            updatedAt: root.updatedAt,
            sourceFichaId: root.sourceFichaId,
          },
          rxAddenda,
        )
        if (root.sourceFichaId) {
          if (!linked[root.sourceFichaId]) linked[root.sourceFichaId] = saved
        } else if (!manual) {
          manual = saved
        }
      }

      for (const doc of docsResult.documents) {
        if (doc.parentId) continue
        if (doc.documentType === 'receipt' && !rc) {
          rc = toSavedDoc(
            {
              id: doc.id,
              parentId: null,
              payload: doc.payload as Record<string, unknown>,
              finalizedAt: doc.finalizedAt,
              updatedAt: doc.updatedAt,
            },
            [],
          )
        }
        if (doc.documentType === 'declaration') {
          const saved = toSavedDoc(
            {
              id: doc.id,
              parentId: null,
              payload: doc.payload as Record<string, unknown>,
              finalizedAt: doc.finalizedAt,
              updatedAt: doc.updatedAt,
            },
            [],
          )
          if (isOpticalResponsibilityDeclaration(doc.payload)) {
            if (!termo) termo = saved
          } else if (!dc) {
            dc = saved
          }
        }
      }
      setLinkedPrescriptionByFichaId(linked)
      setManualPrescription(manual)
      setReceipt(rc)
      setDeclaration(dc)
      setOpticalTerm(termo)
    }

    if (clinicalProntuarios.length > 0) {
      const fichaRows =
        !('error' in fichasResult) && 'records' in fichasResult ? fichasResult.records : []

      const entries = clinicalProntuarios.map((p) => {
        const schemaRows = fichaRows.filter((r) => r.schemaId === p.schema.id)
        const root = schemaRows.find((r) => !r.parentId) ?? null
        if (!root) {
          return [p.schema.id, EMPTY_FICHA_META] as const
        }
        const addenda = schemaRows
          .filter((r) => r.parentId === root.id)
          .map((r) =>
            toVersionable({
              id: r.id,
              parentId: r.parentId,
              payload: r.payload as Record<string, unknown>,
              finalizedAt: r.finalizedAt,
              updatedAt: r.updatedAt,
            }),
          )
        const { versions, latest } = buildClinicalVersionChain(
          toVersionable({
            id: root.id,
            parentId: null,
            payload: root.payload as Record<string, unknown>,
            finalizedAt: root.finalizedAt,
            updatedAt: root.updatedAt,
          }),
          addenda,
        )
        const payload = latest.payload
          ? normalizeClinicalRecordPayload(
              parseClinicalPayload(latest.payload, createEmptyClinicalRecord),
            )
          : null
        return [
          p.schema.id,
          {
            id: root.id,
            currentId: latest.id,
            finalizedAt: latest.finalizedAt ?? root.finalizedAt,
            payload,
            versions,
          } satisfies FichaMetaEntry,
        ] as const
      })
      setFichaMetaBySchema(Object.fromEntries(entries))
    } else {
      setFichaMetaBySchema({})
    }
    setDocsLoaded(true)
  }, [request.id, sessionProfessionalId, clinicalProntuarios])

  useEffect(() => {
    void refreshDocs()
  }, [refreshDocs])

  const awaitingStartConfirm = shouldConfirmAttendanceStart(request)

  function handleConfirmStart() {
    setStartError(null)
    startStartTransition(async () => {
      const res = await startSession(request.id)
      if (res.error) {
        setStartError(res.error)
        return
      }
      publishAttendanceLiveEvent({ type: 'started', bookingId: request.id })
      router.refresh()
    })
  }

  const markSaved = useCallback(() => {
    setAutosaveStatus('saved')
    setAutosaveAt(
      new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }),
    )
  }, [])

  const handleAutosaveStatus = useCallback((status: 'saving' | 'saved' | 'error') => {
    setAutosaveStatus(status)
    if (status === 'saved') {
      setAutosaveAt(
        new Date().toLocaleTimeString('pt-BR', {
          hour: '2-digit',
          minute: '2-digit',
        }),
      )
    }
  }, [])

  /** Só na 1ª criação de rascunho — sem listClinicalDocuments a cada autosave. */
  const handleFichaDraftCreated = useCallback(
    (schemaId: string, id: string) => {
      setFichaMetaBySchema((prev) => {
        const cur = prev[schemaId]
        if (cur?.id) return prev
        return {
          ...prev,
          [schemaId]: {
            id,
            currentId: id,
            finalizedAt: cur?.finalizedAt ?? null,
            payload: cur?.payload ?? null,
            versions: cur?.versions ?? [],
          },
        }
      })
      markSaved()
    },
    [markSaved],
  )

  /** Mantém RX final em memória para sincronizar receita sem refreshDocs. */
  const handleFichaPayloadChange = useCallback(
    (schemaId: string, payload: ClinicalRecordPayload) => {
      setFichaMetaBySchema((prev) => {
        const cur = prev[schemaId] ?? EMPTY_FICHA_META
        return {
          ...prev,
          [schemaId]: {
            ...cur,
            payload,
          },
        }
      })
    },
    [],
  )

  const handleDocumentDraftCreated = useCallback(
    (_id: string) => {
      markSaved()
      // Atualiza tiles do launcher uma vez (1ª criação), sem polling contínuo.
      void refreshDocs()
    },
    [markSaved, refreshDocs],
  )

  const activeFichaProntuario = useMemo(() => {
    if (view.kind !== 'ficha') return null
    return clinicalProntuarios.find((p) => p.schema.id === view.schemaId) ?? null
  }, [view, clinicalProntuarios])

  /** Schema de contexto para documentos / specialty / prefill RX / arquivos. */
  const contextClinical = useMemo(() => {
    if (
      (view.kind === 'ficha' || view.kind === 'document' || view.kind === 'files') &&
      view.schemaId
    ) {
      const fromView = clinicalProntuarios.find((p) => p.schema.id === view.schemaId)
      if (fromView) return fromView
    }
    for (const p of clinicalProntuarios) {
      const meta = fichaMetaBySchema[p.schema.id]
      if (meta?.payload && clinicalRecordHasPrescribedRx(meta.payload)) return p
    }
    for (const p of clinicalProntuarios) {
      if (fichaMetaBySchema[p.schema.id]?.id) return p
    }
    return clinicalProntuarios[0] ?? null
  }, [view, clinicalProntuarios, fichaMetaBySchema])

  const filesContext = useMemo(() => {
    if (!contextClinical) return { module: null, files: [] as FileEntry[] }
    return sessionFilesForProntuario(contextClinical, request.id)
  }, [contextClinical, request.id])

  const contextFichaMeta = contextClinical
    ? (fichaMetaBySchema[contextClinical.schema.id] ?? EMPTY_FICHA_META)
    : EMPTY_FICHA_META

  const activeFichaMeta = activeFichaProntuario
    ? (fichaMetaBySchema[activeFichaProntuario.schema.id] ?? EMPTY_FICHA_META)
    : EMPTY_FICHA_META

  const documentIssuerMode = useMemo(() => {
    if (!contextClinical) return 'professional' as const
    return issuerModeFromSchema(contextClinical.schema)
  }, [contextClinical])

  const prescriptionFromFicha = useMemo(() => {
    if (!contextFichaMeta.payload || !clinicalEditorContext) return null
    if (!clinicalRecordHasPrescribedRx(contextFichaMeta.payload)) return null
    const header = resolveDocumentHeader(
      documentIssuerMode,
      clinicalEditorContext.professionalHeader,
      clinicalEditorContext.clinicHeader,
    )
    return applyFooterCity(
      applyPatientName(
        applyHeaderAndPaper(
          mapFichaToPrescription(contextFichaMeta.payload),
          header,
          clinicalEditorContext.defaultPaperSize,
        ),
        request.patient_name,
      ),
      clinicalEditorContext.clinicCity,
    )
  }, [
    contextFichaMeta.payload,
    clinicalEditorContext,
    documentIssuerMode,
    request.patient_name,
  ])

  const linkedPrescription = contextFichaMeta.id
    ? (linkedPrescriptionByFichaId[contextFichaMeta.id] ?? null)
    : null

  const hasLinkedRxForContext = Boolean(
    linkedPrescription ||
      (contextFichaMeta.payload && clinicalRecordHasPrescribedRx(contextFichaMeta.payload)),
  )

  const resolvedLinkedPrescriptionPayload = useMemo(() => {
    if (linkedPrescription?.payload) {
      const normalized = normalizePrescriptionPayload(linkedPrescription.payload)
      if (!linkedPrescription.finalizedAt && contextFichaMeta.payload) {
        return mergePrescriptionFromFicha(normalized, contextFichaMeta.payload)
      }
      return normalized
    }
    return prescriptionFromFicha
  }, [linkedPrescription, contextFichaMeta.payload, prescriptionFromFicha])

  const resolvedManualPrescriptionPayload = useMemo(() => {
    if (!clinicalEditorContext) return null
    if (manualPrescription?.payload) {
      return normalizePrescriptionPayload(manualPrescription.payload)
    }
    const header = resolveDocumentHeader(
      documentIssuerMode,
      clinicalEditorContext.professionalHeader,
      clinicalEditorContext.clinicHeader,
    )
    return applyFooterCity(
      applyPatientName(
        applyHeaderAndPaper(
          createEmptyPrescription(),
          header,
          clinicalEditorContext.defaultPaperSize,
        ),
        request.patient_name,
      ),
      clinicalEditorContext.clinicCity,
    )
  }, [
    clinicalEditorContext,
    documentIssuerMode,
    manualPrescription,
    request.patient_name,
  ])

  const specialty = contextClinical
    ? specialtyFromSchemaKind(contextClinical.schema.schema_kind)
    : null

  const canFicha = Boolean(clinicalProntuarios.length > 0 && canEditClinicalFicha(accessMode))
  const canRx = canCreateClinicalDocumentType(accessMode, 'prescription', prescriptionAccess)
  const canDecl = canCreateClinicalDocumentType(accessMode, 'declaration')
  const canReceipt = canCreateClinicalDocumentType(accessMode, 'receipt')

  const multipleClinical = clinicalProntuarios.length > 1
  const docsSchemaId = contextClinical?.schema.id ?? clinicalProntuarios[0]?.schema.id ?? ''
  const useSchemaGroups =
    clinicalProntuarios.length + modularProntuarios.length > 1

  const activePrescriptionKind =
    view.kind === 'document' && view.documentType === 'prescription'
      ? (view.prescriptionKind ?? 'linked')
      : null

  const docTitle =
    view.kind === 'ficha'
      ? activeFichaProntuario
        ? multipleClinical
          ? activeFichaProntuario.schema.name
          : 'Ficha clínica'
        : 'Ficha clínica'
      : view.kind === 'document'
        ? view.documentType === 'prescription'
          ? activePrescriptionKind === 'manual'
            ? 'Receita avulsa'
            : 'Receita'
          : view.documentType === 'declaration'
            ? view.declarationVariant === 'optical_responsibility'
              ? 'Termo de declaração de prescrição'
              : 'Declaração de Comparecimento'
            : 'Recibo'
        : view.kind === 'files'
          ? 'Arquivos'
          : view.kind === 'modular'
            ? modularProntuarios.find((p) => p.schema.id === view.schemaId)?.schema.name ??
              'Prontuário'
            : view.kind === 'historico'
              ? (historyPreviewTitle ?? 'Histórico')
              : null

  const backToLauncher = () => {
    setFichaHeaderActions(null)
    setHistoryPreviewTitle(null)
    setView({ kind: 'launcher' })
    void refreshDocs()
    router.refresh()
  }

  const handleHeaderBack = () => {
    if (view.kind === 'historico' && historyPreviewTitle) {
      historyViewRef.current?.clearPreview()
      return
    }
    backToLauncher()
  }

  const showClinicalQuickNav =
    Boolean(contextClinical) &&
    (view.kind === 'ficha' || view.kind === 'document' || view.kind === 'files')

  const clinicalDocNavItems = useMemo((): AtendimentoBottomNavItem[] => {
    if (!showClinicalQuickNav || !contextClinical) return []

    const items: AtendimentoBottomNavItem[] = []

    if (canFicha) {
      items.push({
        id: 'ficha',
        label: 'Ficha',
        icon: launcherIcons.ficha,
        active: view.kind === 'ficha',
        status: fichaTileStatus(contextFichaMeta),
        onClick: () => setView({ kind: 'ficha', schemaId: docsSchemaId }),
      })
    }

    if ((canRx || linkedPrescription) && hasLinkedRxForContext) {
      items.push({
        id: 'receita',
        label: 'Receita',
        icon: launcherIcons.receita,
        active:
          view.kind === 'document' &&
          view.documentType === 'prescription' &&
          (view.prescriptionKind ?? 'linked') === 'linked',
        status: docStatus(linkedPrescription),
        disabled: !docsLoaded || (!canRx && !linkedPrescription),
        onClick: () =>
          setView({
            kind: 'document',
            documentType: 'prescription',
            schemaId: docsSchemaId,
            prescriptionKind: 'linked',
          }),
      })
    }

    if (canRx || manualPrescription) {
      items.push({
        id: 'avulsa',
        label: 'Avulsa',
        icon: launcherIcons.receitaAvulsa,
        active:
          view.kind === 'document' &&
          view.documentType === 'prescription' &&
          view.prescriptionKind === 'manual',
        status: docStatus(manualPrescription),
        disabled: !docsLoaded || (!canRx && !manualPrescription),
        onClick: () =>
          setView({
            kind: 'document',
            documentType: 'prescription',
            schemaId: docsSchemaId,
            prescriptionKind: 'manual',
          }),
      })
    }

    items.push({
      id: 'arquivos',
      label: 'Arquivos',
      shortLabel: 'Arq.',
      icon: launcherIcons.arquivos,
      active: view.kind === 'files',
      status: filesContext.files.length > 0 ? 'ready' : 'empty',
      onClick: () => setView({ kind: 'files', schemaId: docsSchemaId }),
    })

    if (canDecl || declaration) {
      items.push({
        id: 'declaracao',
        label: 'Declaração',
        shortLabel: 'Decl.',
        icon: launcherIcons.declaracao,
        active:
          view.kind === 'document' &&
          view.documentType === 'declaration' &&
          view.declarationVariant !== 'optical_responsibility',
        status: docStatus(declaration),
        disabled: !docsLoaded,
        onClick: () =>
          setView({
            kind: 'document',
            documentType: 'declaration',
            schemaId: docsSchemaId,
            declarationVariant: 'attendance',
          }),
      })
    }

    if (canDecl || opticalTerm) {
      items.push({
        id: 'termo',
        label: 'Termo',
        icon: launcherIcons.termo,
        active:
          view.kind === 'document' &&
          view.documentType === 'declaration' &&
          view.declarationVariant === 'optical_responsibility',
        status: docStatus(opticalTerm),
        disabled: !docsLoaded,
        onClick: () =>
          setView({
            kind: 'document',
            documentType: 'declaration',
            schemaId: docsSchemaId,
            declarationVariant: 'optical_responsibility',
          }),
      })
    }

    if (canReceipt || receipt) {
      items.push({
        id: 'recibo',
        label: 'Recibo',
        shortLabel: 'Rec.',
        icon: launcherIcons.recibo,
        active: view.kind === 'document' && view.documentType === 'receipt',
        status: docStatus(receipt),
        disabled: !docsLoaded,
        onClick: () =>
          setView({
            kind: 'document',
            documentType: 'receipt',
            schemaId: docsSchemaId,
          }),
      })
    }

    return items
  }, [
    showClinicalQuickNav,
    contextClinical,
    canFicha,
    canRx,
    canDecl,
    canReceipt,
    linkedPrescription,
    manualPrescription,
    declaration,
    opticalTerm,
    receipt,
    hasLinkedRxForContext,
    contextFichaMeta,
    docsSchemaId,
    docsLoaded,
    filesContext.files.length,
    view,
  ])

  const clinicalQuickNav =
    clinicalDocNavItems.length > 0 ? (
      <nav
        className="flex w-full items-center justify-center gap-2"
        aria-label="Acesso rápido a documentos"
      >
        <span className="mr-2 hidden shrink-0 text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant sm:inline">
          Acesso rápido
        </span>
        {clinicalDocNavItems.map((item) => (
          <QuickDocChip
            key={item.id}
            label={item.label}
            shortLabel={item.shortLabel}
            icon={item.icon}
            tone={
              item.id === 'ficha'
                ? 'ficha'
                : item.id === 'receita'
                  ? 'receita'
                  : item.id === 'avulsa'
                    ? 'receita_avulsa'
                    : item.id === 'arquivos'
                      ? 'arquivos'
                      : item.id === 'declaracao'
                        ? 'comparecimento'
                        : item.id === 'termo'
                          ? 'termo'
                          : 'recibo'
            }
            active={item.active}
            disabled={item.disabled}
            status={item.status}
            onClick={item.onClick}
          />
        ))}
      </nav>
    ) : null

  const mobileDocBottomNav =
    clinicalDocNavItems.length > 0 ? (
      <AtendimentoMobileBottomNav items={clinicalDocNavItems} />
    ) : null

  const showDocumentsSection = Boolean(
    clinicalProntuarios.length > 0 && clinicalEditorContext && sessionProfessionalId,
  )

  const attendanceLiveGuard = (
    <AttendanceLiveGuard
      bookingId={request.id}
      sessionStartedAt={request.session_started_at}
      sessionEndedAt={sessionEndedAt}
      sessionPausedAt={sessionPausedAt}
      status={sessionEnded ? 'done' : request.status}
    />
  )

  if (awaitingStartConfirm) {
    return (
      <>
        {attendanceLiveGuard}
        <StartAttendanceConfirm
          patientName={request.patient_name}
          booking={{
            id: request.id,
            preferredDate: request.preferred_date,
            preferredTime: request.preferred_time,
            serviceName: request.service_name,
          }}
          isPending={isStarting}
          error={startError}
          onConfirm={handleConfirmStart}
          onCancel={exitToPatientWorkspace}
        />
      </>
    )
  }

  if (awaitingAssumeControl) {
    return (
      <>
        {attendanceLiveGuard}
        <AssumeSessionControl
          patientName={request.patient_name}
          serviceName={request.service_name}
          isPreReady={sessionPreReady}
          isSoftLockTakeover={softLockHeldByOther && !sessionPaused}
          isPending={isAssuming}
          error={assumeError}
          onConfirm={handleAssumeControl}
          onCancel={exitToPatientWorkspace}
        />
      </>
    )
  }

  return (
    <>
      {attendanceLiveGuard}
      <AtendimentoShell
        patientName={request.patient_name}
        serviceName={request.service_name}
        elapsedLabel={
          <AtendimentoElapsedClock
            startedAt={request.session_started_at}
            endedAt={sessionEndedAt}
            pausedAt={sessionPausedAt}
            pauseAccumulatedSeconds={pauseAccumulatedSeconds}
          />
        }
        sessionRunning={sessionRunning}
        sessionPaused={sessionPaused}
        sessionPreReady={sessionPreReady}
        sessionEnded={sessionEnded}
        autosaveStatus={autosaveStatus}
        autosaveAtLabel={autosaveAt}
        onExit={exitToPatientWorkspace}
        onPauseSession={sessionRunning ? handlePauseSession : undefined}
        onConcludePreAttendance={sessionRunning ? handleConcludePreAttendance : undefined}
        pausePending={isPausing}
        concludePrePending={isConcludingPre}
        onEndSession={
          canEndSession
            ? () => {
                // Modal abre na hora; flush fica no submit (evita atraso sem feedback).
                setShowEndModal(true)
              }
            : undefined
        }
        docTitle={docTitle}
        onBackToLauncher={view.kind === 'launcher' ? undefined : handleHeaderBack}
        headerActions={
          view.kind === 'ficha' || view.kind === 'document' ? fichaHeaderActions : null
        }
        headerSubnav={clinicalQuickNav}
        mobileBottomNav={mobileDocBottomNav}
        scrollResetKey={atendimentoViewScrollKey(view)}
      >
        {startError ? (
          <p className="mb-4 rounded-xl border border-error/30 bg-error-container/30 px-4 py-3 text-sm text-error">
            {startError}
          </p>
        ) : null}

        {!sessionProfessionalId || !clinicalEditorContext ? (
          <p className="rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-4 text-sm text-on-surface-variant">
            Não foi possível carregar o contexto clínico deste atendimento. Verifique o profissional
            vinculado.
          </p>
        ) : null}

        {view.kind === 'launcher' ? (
          <div className="flex flex-col gap-5 pb-2 sm:gap-10 sm:pb-6">
            {useSchemaGroups ? (
              <>
                <section className="flex flex-col gap-4">
                  <SectionHeading
                    eyebrow="Consulta"
                    title="Fichas do atendimento"
                    hint="Cada ficha com seus documentos e arquivos"
                  />
                  <div className="flex flex-col gap-3">
                    {clinicalProntuarios.map((p) => {
                      const schemaId = p.schema.id
                      const meta = fichaMetaBySchema[schemaId]
                      const status = fichaTileStatus(meta)
                      const showFicha = canFicha || Boolean(meta?.id) || sessionEnded
                      const supportsRx = supportsClinicalPrescription(p.schema.schema_kind)
                      const isPsicanalise = isPsicanaliseSchemaKind(p.schema.schema_kind)
                      const modelLabel = isPsicanalise ? 'Psicanálise' : 'Optometrista'
                      const schemaFiles = sessionFilesForProntuario(p, request.id)
                      const linkedForSchema = meta?.id
                        ? (linkedPrescriptionByFichaId[meta.id] ?? null)
                        : null
                      const schemaHasLinkedRx = Boolean(
                        linkedForSchema ||
                          (meta?.payload && clinicalRecordHasPrescribedRx(meta.payload)),
                      )
                      const showLinkedRx =
                        supportsRx && (canRx || linkedForSchema) && schemaHasLinkedRx
                      const showManualRx = supportsRx && (canRx || manualPrescription)
                      const showDecl = canDecl || declaration
                      const showTermo = !isPsicanalise && (canDecl || opticalTerm)
                      const showReceipt = canReceipt || receipt

                      if (
                        !showFicha &&
                        !showLinkedRx &&
                        !showManualRx &&
                        !showDecl &&
                        !showTermo &&
                        !showReceipt
                      ) {
                        return null
                      }

                      return (
                        <AtendimentoSchemaGroup
                          key={schemaId}
                          title={p.schema.name}
                          subtitle={`Ficha de profissionais · ${modelLabel}`}
                          colorDot={p.schema.color}
                          open={expandedGroupIds[schemaId] ?? true}
                          onToggle={() => toggleGroup(schemaId)}
                          trailing={
                            <span className="rounded-full bg-surface-container-high px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-on-surface-variant ring-1 ring-outline-variant/40">
                              {fichaStatusLabel(status)}
                            </span>
                          }
                        >
                          <div className="flex flex-col gap-5">
                            <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                              {showFicha ? (
                                <LauncherTile
                                  title="Ficha clínica"
                                  subtitle="Exame e registro"
                                  status={status}
                                  statusLabel={fichaStatusLabel(status)}
                                  icon={launcherIcons.ficha}
                                  accent="ficha"
                                  layout="compact"
                                  emphasized
                                  onClick={() => setView({ kind: 'ficha', schemaId })}
                                  disabled={!docsLoaded}
                                />
                              ) : null}
                              {showLinkedRx ? (
                                <LauncherTile
                                  title="Receita"
                                  subtitle="Da ficha · RX final"
                                  status={docStatus(linkedForSchema)}
                                  statusLabel={emptyOrReadyLabel(
                                    docStatus(linkedForSchema),
                                    'Não gerada',
                                    'Pronta',
                                  )}
                                  icon={launcherIcons.receita}
                                  accent="receita"
                                  layout="compact"
                                  emphasized
                                  onClick={() =>
                                    setView({
                                      kind: 'document',
                                      documentType: 'prescription',
                                      schemaId,
                                      prescriptionKind: 'linked',
                                    })
                                  }
                                  disabled={!docsLoaded || (!canRx && !linkedForSchema)}
                                />
                              ) : null}
                              {showManualRx ? (
                                <LauncherTile
                                  title="Receita avulsa"
                                  subtitle="Sem vínculo com a ficha"
                                  status={docStatus(manualPrescription)}
                                  statusLabel={emptyOrReadyLabel(
                                    docStatus(manualPrescription),
                                    'Não gerada',
                                    'Pronta',
                                  )}
                                  icon={launcherIcons.receitaAvulsa}
                                  accent="receita_avulsa"
                                  layout="compact"
                                  onClick={() =>
                                    setView({
                                      kind: 'document',
                                      documentType: 'prescription',
                                      schemaId,
                                      prescriptionKind: 'manual',
                                    })
                                  }
                                  disabled={!docsLoaded || (!canRx && !manualPrescription)}
                                />
                              ) : null}
                            </div>

                            {showDecl || showTermo ? (
                              <div className="flex flex-col gap-2.5">
                                <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-on-surface-variant">
                                  Termos e declaração
                                </p>
                                <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                                  {showDecl ? (
                                    <LauncherTile
                                      title="Declaração"
                                      subtitle="Comparecimento"
                                      status={docStatus(declaration)}
                                      icon={launcherIcons.declaracao}
                                      accent="declaracao"
                                      layout="compact"
                                      onClick={() =>
                                        setView({
                                          kind: 'document',
                                          documentType: 'declaration',
                                          schemaId,
                                          declarationVariant: 'attendance',
                                        })
                                      }
                                      disabled={!docsLoaded}
                                    />
                                  ) : null}
                                  {showTermo ? (
                                    <LauncherTile
                                      title="Termo"
                                      subtitle="Responsabilidade"
                                      status={docStatus(opticalTerm)}
                                      statusLabel={emptyOrReadyLabel(
                                        docStatus(opticalTerm),
                                        'Não iniciado',
                                        'Pronto',
                                      )}
                                      icon={launcherIcons.termo}
                                      accent="termo"
                                      layout="compact"
                                      onClick={() =>
                                        setView({
                                          kind: 'document',
                                          documentType: 'declaration',
                                          schemaId,
                                          declarationVariant: 'optical_responsibility',
                                        })
                                      }
                                      disabled={!docsLoaded}
                                    />
                                  ) : null}
                                </div>
                              </div>
                            ) : null}

                            <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                              <LauncherTile
                                title="Arquivos"
                                subtitle="Anexos"
                                status={schemaFiles.files.length > 0 ? 'ready' : 'empty'}
                                statusLabel={
                                  schemaFiles.files.length > 0
                                    ? `${schemaFiles.files.length}`
                                    : 'Vazio'
                                }
                                icon={launcherIcons.arquivos}
                                accent="arquivos"
                                layout="compact"
                                onClick={() => setView({ kind: 'files', schemaId })}
                                disabled={!docsLoaded}
                              />
                              {showReceipt ? (
                                <LauncherTile
                                  title="Recibo"
                                  subtitle="Pagamento"
                                  status={docStatus(receipt)}
                                  icon={launcherIcons.recibo}
                                  accent="recibo"
                                  layout="compact"
                                  onClick={() =>
                                    setView({
                                      kind: 'document',
                                      documentType: 'receipt',
                                      schemaId,
                                    })
                                  }
                                  disabled={!docsLoaded}
                                />
                              ) : null}
                            </div>
                          </div>
                        </AtendimentoSchemaGroup>
                      )
                    })}

                    {modularProntuarios.map((p) => (
                      <AtendimentoSchemaGroup
                        key={p.schema.id}
                        title={p.schema.name}
                        subtitle="Ficha customizada"
                        colorDot={p.schema.color}
                        open={expandedGroupIds[p.schema.id] ?? true}
                        onToggle={() => toggleGroup(p.schema.id)}
                      >
                        <LauncherTile
                          title={p.schema.name}
                          subtitle="Abrir formulário da clínica"
                          icon={launcherIcons.prontuario}
                          colorDot={p.schema.color}
                          accent="prontuario"
                          layout="row"
                          onClick={() => setView({ kind: 'modular', schemaId: p.schema.id })}
                        />
                      </AtendimentoSchemaGroup>
                    ))}
                  </div>
                </section>

                {canReceivePayment ? (
                  <section className="flex flex-col gap-4">
                    <SectionHeading
                      eyebrow="Cobrança"
                      title="Financeiro"
                      hint="Pagamento desta consulta"
                    />
                    <div className="grid grid-cols-1 gap-3 sm:max-w-md">
                      <LauncherTile
                        title="Receber Pagamento"
                        subtitle={
                          billingSummary === 'pending'
                            ? 'Registrar pagamento da consulta'
                            : `Pagamento: ${BILLING_STATUS_SUMMARY_LABELS[billingSummary]}`
                        }
                        status={receiveTileStatus}
                        statusLabel={BILLING_STATUS_SUMMARY_LABELS[billingSummary]}
                        icon={launcherIcons.receber}
                        accent="receber"
                        layout="row"
                        emphasized
                        onClick={() => setShowPaymentModal(true)}
                      />
                    </div>
                  </section>
                ) : null}
              </>
            ) : (
              <>
                {/* Layout único — uma ficha */}
                {(clinicalProntuarios.length > 0 && clinicalEditorContext && sessionProfessionalId) ||
                (showDocumentsSection && (canRx || linkedPrescription || manualPrescription)) ? (
                  <section className="flex flex-col gap-4">
                    <SectionHeading
                      eyebrow="Consulta"
                      title="Ficha clínica"
                      hint="Registro do exame e receita"
                    />
                    <div className="grid grid-cols-2 gap-2.5 md:gap-3">
                      {clinicalProntuarios.length > 0 &&
                      clinicalEditorContext &&
                      sessionProfessionalId
                        ? clinicalProntuarios.map((p) => {
                            const meta = fichaMetaBySchema[p.schema.id]
                            const status = fichaTileStatus(meta)
                            const showTile = canFicha || Boolean(meta?.id) || sessionEnded
                            if (!showTile) return null
                            return (
                              <LauncherTile
                                key={p.schema.id}
                                title="Ficha clínica"
                                subtitle="Exame e registro"
                                status={status}
                                statusLabel={fichaStatusLabel(status)}
                                icon={launcherIcons.ficha}
                                accent="ficha"
                                layout="compact"
                                emphasized
                                onClick={() => setView({ kind: 'ficha', schemaId: p.schema.id })}
                                disabled={!docsLoaded}
                              />
                            )
                          })
                        : null}

                      {showDocumentsSection &&
                      (canRx || linkedPrescription) &&
                      hasLinkedRxForContext ? (
                        <LauncherTile
                          title="Receita"
                          subtitle="Da ficha · RX"
                          status={docStatus(linkedPrescription)}
                          statusLabel={emptyOrReadyLabel(
                            docStatus(linkedPrescription),
                            'Não gerada',
                            'Pronta',
                          )}
                          icon={launcherIcons.receita}
                          accent="receita"
                          layout="compact"
                          emphasized
                          onClick={() =>
                            setView({
                              kind: 'document',
                              documentType: 'prescription',
                              schemaId: docsSchemaId,
                              prescriptionKind: 'linked',
                            })
                          }
                          disabled={!docsLoaded || (!canRx && !linkedPrescription)}
                        />
                      ) : null}

                      {showDocumentsSection && (canRx || manualPrescription) ? (
                        <LauncherTile
                          title="Receita avulsa"
                          subtitle="Sem vínculo"
                          status={docStatus(manualPrescription)}
                          statusLabel={emptyOrReadyLabel(
                            docStatus(manualPrescription),
                            'Não gerada',
                            'Pronta',
                          )}
                          icon={launcherIcons.receitaAvulsa}
                          accent="receita_avulsa"
                          layout="compact"
                          onClick={() =>
                            setView({
                              kind: 'document',
                              documentType: 'prescription',
                              schemaId: docsSchemaId,
                              prescriptionKind: 'manual',
                            })
                          }
                          disabled={!docsLoaded || (!canRx && !manualPrescription)}
                        />
                      ) : null}
                    </div>
                  </section>
                ) : null}

                {showDocumentsSection && (canDecl || declaration || opticalTerm) ? (
                  <section className="flex flex-col gap-4">
                    <SectionHeading
                      eyebrow="Documentos"
                      title="Termos e declaração"
                      hint="Comparecimento e responsabilidade"
                    />
                    <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                      {canDecl || declaration ? (
                        <LauncherTile
                          title="Declaração"
                          subtitle="Comparecimento"
                          status={docStatus(declaration)}
                          icon={launcherIcons.declaracao}
                          accent="declaracao"
                          layout="compact"
                          onClick={() =>
                            setView({
                              kind: 'document',
                              documentType: 'declaration',
                              schemaId: docsSchemaId,
                              declarationVariant: 'attendance',
                            })
                          }
                          disabled={!docsLoaded}
                        />
                      ) : null}

                      {canDecl || opticalTerm ? (
                        <LauncherTile
                          title="Termo"
                          subtitle="Responsabilidade"
                          status={docStatus(opticalTerm)}
                          statusLabel={emptyOrReadyLabel(
                            docStatus(opticalTerm),
                            'Não iniciado',
                            'Pronto',
                          )}
                          icon={launcherIcons.termo}
                          accent="termo"
                          layout="compact"
                          onClick={() =>
                            setView({
                              kind: 'document',
                              documentType: 'declaration',
                              schemaId: docsSchemaId,
                              declarationVariant: 'optical_responsibility',
                            })
                          }
                          disabled={!docsLoaded}
                        />
                      ) : null}
                    </div>
                  </section>
                ) : null}

                {showDocumentsSection ||
                modularProntuarios.length > 0 ||
                (showDocumentsSection && (canReceipt || receipt)) ||
                canReceivePayment ? (
                  <div className="grid grid-cols-1 gap-10 md:grid-cols-2 md:gap-6">
                    {showDocumentsSection ? (
                      <section className="flex flex-col gap-4">
                        <SectionHeading
                          eyebrow="Anexos"
                          title="Arquivos do atendimento"
                          hint="PDF ou imagens vinculados a esta consulta"
                        />
                        <LauncherTile
                          title="Arquivos"
                          subtitle="Anexos do atendimento"
                          status={filesContext.files.length > 0 ? 'ready' : 'empty'}
                          statusLabel={
                            filesContext.files.length > 0
                              ? `${filesContext.files.length} arquivo${filesContext.files.length === 1 ? '' : 's'}`
                              : 'Nenhum anexo'
                          }
                          icon={launcherIcons.arquivos}
                          accent="arquivos"
                          onClick={() => setView({ kind: 'files', schemaId: docsSchemaId })}
                          disabled={!docsLoaded || !docsSchemaId}
                        />
                      </section>
                    ) : null}

                    {modularProntuarios.length > 0 ||
                    (showDocumentsSection && (canReceipt || receipt)) ||
                    canReceivePayment ? (
                      <section className="flex flex-col gap-4">
                        <SectionHeading
                          eyebrow="Cobrança"
                          title="Financeiro"
                          hint="Recibo e recebimento"
                        />
                        <div className="flex flex-col gap-3">
                          {(showDocumentsSection && (canReceipt || receipt)) ||
                          canReceivePayment ? (
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                              {canReceivePayment ? (
                                <LauncherTile
                                  title="Receber Pagamento"
                                  subtitle={
                                    billingSummary === 'pending'
                                      ? 'Registrar pagamento da consulta'
                                      : `Pagamento: ${BILLING_STATUS_SUMMARY_LABELS[billingSummary]}`
                                  }
                                  status={receiveTileStatus}
                                  statusLabel={BILLING_STATUS_SUMMARY_LABELS[billingSummary]}
                                  icon={launcherIcons.receber}
                                  accent="receber"
                                  layout="row"
                                  emphasized
                                  onClick={() => setShowPaymentModal(true)}
                                />
                              ) : null}

                              {showDocumentsSection && (canReceipt || receipt) ? (
                                <LauncherTile
                                  title="Recibo"
                                  subtitle="Comprovante"
                                  status={docStatus(receipt)}
                                  icon={launcherIcons.recibo}
                                  accent="recibo"
                                  layout="compact"
                                  onClick={() =>
                                    setView({
                                      kind: 'document',
                                      documentType: 'receipt',
                                      schemaId: docsSchemaId,
                                    })
                                  }
                                  disabled={!docsLoaded}
                                />
                              ) : null}
                            </div>
                          ) : null}

                          {modularProntuarios.map((p) => (
                            <LauncherTile
                              key={p.schema.id}
                              title={p.schema.name}
                              subtitle="Formulário da clínica"
                              icon={launcherIcons.prontuario}
                              colorDot={p.schema.color}
                              accent="prontuario"
                              layout="row"
                              onClick={() => setView({ kind: 'modular', schemaId: p.schema.id })}
                            />
                          ))}
                        </div>
                      </section>
                    ) : null}
                  </div>
                ) : null}
              </>
            )}

            {request.business_patient_id ? (
              <section className="flex flex-col gap-4">
                <LauncherTile
                  title="Ver histórico completo"
                  subtitle="Atendimentos KLIEEN e backup de sistema anterior"
                  icon={launcherIcons.historico}
                  accent="historico"
                  layout="row"
                  onClick={() => setView({ kind: 'historico' })}
                />
              </section>
            ) : null}

            {modularProntuarios.length === 0 && clinicalProntuarios.length === 0 ? (
              <p className="text-sm italic text-on-surface-variant">
                Nenhum prontuário ativo. Configure no painel administrativo.
              </p>
            ) : null}
          </div>
        ) : null}

        {view.kind === 'historico' && request.business_patient_id ? (
          <AtendimentoHistoryView
            ref={historyViewRef}
            businessId={businessId}
            businessPatientId={request.business_patient_id}
            professionalId={sessionProfessionalId}
            editorContext={clinicalEditorContext}
            patient={{
              fullName: request.patient_name,
              birthDate: patientBirthDate,
              phone: request.patient_phone,
              occupation: patientOccupation,
              cpf: patientCpf,
              city: patientCity,
            }}
            isSecretariado={isSecretariado}
            canUseClinicalPrescription={canUseClinicalPrescription}
            onPreviewChange={handleHistoryPreviewChange}
          />
        ) : null}

        {view.kind === 'modular' ? (
          <ProntuarioPanel
            businessId={businessId}
            patientPhone={request.patient_phone}
            patientName={request.patient_name}
            prontuarios={modularProntuarios.filter((p) => p.schema.id === view.schemaId)}
            bookingId={request.id}
            businessPatientId={request.business_patient_id}
            contactPhoneAvailable={request.contact_phone_available !== false}
            professionalId={sessionProfessionalId}
            patientBirthDate={patientBirthDate}
            patientOccupation={patientOccupation}
            patientCity={patientCity}
            patientCpf={patientCpf}
            editorContext={clinicalEditorContext}
            readOnly={sessionEnded}
          />
        ) : null}

        {view.kind === 'ficha' &&
        activeFichaProntuario &&
        clinicalEditorContext &&
        sessionProfessionalId ? (
          <ClinicalFichaExportHeaderProvider setActions={setFichaHeaderActions}>
            <div className="space-y-4">
            <ClinicalProntuarioFichaPanel
              schema={activeFichaProntuario.schema}
              businessId={businessId}
              bookingId={request.id}
              businessPatientId={request.business_patient_id}
              professionalId={sessionProfessionalId}
              editorContext={clinicalEditorContext}
              patient={{
                fullName: request.patient_name,
                birthDate: patientBirthDate,
                phone: request.patient_phone,
                occupation: patientOccupation,
                cpf: patientCpf,
                city: patientCity,
              }}
              readOnly={sessionEnded || Boolean(activeFichaMeta.finalizedAt)}
              allowAddendum={canEditClinicalFicha(
                resolveClinicalDocumentAccessMode(isSecretariado, false),
              )}
              addendumRootId={activeFichaMeta.id}
              prefetchedSession={
                activeFichaMeta.currentId
                  ? {
                      recordId: activeFichaMeta.currentId,
                      payload: (activeFichaMeta.payload as unknown as Record<
                        string,
                        unknown
                      >) ?? null,
                      finalizedAt: activeFichaMeta.finalizedAt,
                      parentId:
                        activeFichaMeta.currentId === activeFichaMeta.id
                          ? null
                          : activeFichaMeta.id,
                    }
                  : undefined
              }
              hideDocumentActions
              enableAutosave={!sessionEnded}
              onAutosaveStatus={handleAutosaveStatus}
              onPayloadChange={(payload) =>
                handleFichaPayloadChange(activeFichaProntuario.schema.id, payload)
              }
              onSaved={(id) => {
                handleFichaDraftCreated(activeFichaProntuario.schema.id, id)
              }}
            />
            <ClinicalVersionHistory
              versions={activeFichaMeta.versions}
              activeVersionId={activeFichaMeta.currentId}
              source="ficha"
            />
            </div>
          </ClinicalFichaExportHeaderProvider>
        ) : null}

        {view.kind === 'files' && contextClinical ? (
          <div className="rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-4 sm:p-5">
            {filesContext.module ? (
              <FilesModule
                module={filesContext.module}
                schemaId={contextClinical.schema.id}
                patientPhone={request.patient_phone}
                patientName={request.patient_name}
                businessId={businessId}
                initialFiles={filesContext.files}
                bookingId={request.id}
                businessPatientId={request.business_patient_id}
                contactPhoneAvailable={request.contact_phone_available !== false}
                readOnly={false}
              />
            ) : (
              <p className="text-sm text-on-surface-variant">
                O módulo de arquivos ainda não está disponível nesta ficha. Atualize a página ou
                contate o suporte.
              </p>
            )}
          </div>
        ) : null}

        {view.kind === 'document' &&
        contextClinical &&
        clinicalEditorContext &&
        sessionProfessionalId &&
        request.business_patient_id &&
        specialty ? (
          <div className="space-y-3">
            <ClinicalFichaExportHeaderProvider setActions={setFichaHeaderActions}>
              <ClinicalDocumentEditor
              key={`${view.documentType}-${
                view.documentType === 'prescription'
                  ? `${view.prescriptionKind ?? 'linked'}-${
                      (view.prescriptionKind ?? 'linked') === 'manual'
                        ? manualPrescription?.id ?? 'new-manual-rx'
                        : linkedPrescription?.id ?? 'new-linked-rx'
                    }`
                  : view.documentType === 'declaration'
                    ? view.declarationVariant === 'optical_responsibility'
                      ? opticalTerm?.id ?? 'new-termo'
                      : declaration?.id ?? 'new-decl'
                    : receipt?.id ?? 'new-rc'
              }`}
              businessId={businessId}
              businessPatientId={request.business_patient_id}
              professionalId={sessionProfessionalId}
              bookingId={request.id}
              documentType={view.documentType}
              editorContext={clinicalEditorContext}
              patientName={request.patient_name}
              patientCpf={patientCpf}
              specialtyContext={specialty}
              hideHeading
              sourceFichaId={
                view.documentType === 'prescription' &&
                (view.prescriptionKind ?? 'linked') === 'linked'
                  ? contextFichaMeta.id
                  : null
              }
              documentIssuerMode={documentIssuerMode}
              declarationVariant={
                view.documentType === 'declaration'
                  ? view.declarationVariant ?? 'attendance'
                  : undefined
              }
              initialDocumentId={
                view.documentType === 'prescription'
                  ? (view.prescriptionKind ?? 'linked') === 'manual'
                    ? manualPrescription?.id ?? null
                    : linkedPrescription?.id ?? null
                  : view.documentType === 'declaration'
                    ? view.declarationVariant === 'optical_responsibility'
                      ? opticalTerm?.id ?? null
                      : declaration?.id ?? null
                    : receipt?.id ?? null
              }
              initialPayload={
                view.documentType === 'prescription'
                  ? ((view.prescriptionKind ?? 'linked') === 'manual'
                      ? (resolvedManualPrescriptionPayload as unknown as Record<
                          string,
                          unknown
                        > | null)
                      : (resolvedLinkedPrescriptionPayload as unknown as Record<
                          string,
                          unknown
                        > | null)) ?? null
                  : view.documentType === 'declaration'
                    ? view.declarationVariant === 'optical_responsibility'
                      ? opticalTerm?.payload ?? null
                      : declaration?.payload ?? null
                    : receipt?.payload ?? null
              }
              initialFinalizedAt={
                view.documentType === 'prescription'
                  ? (view.prescriptionKind ?? 'linked') === 'manual'
                    ? manualPrescription?.finalizedAt ?? null
                    : linkedPrescription?.finalizedAt ?? null
                  : view.documentType === 'declaration'
                    ? view.declarationVariant === 'optical_responsibility'
                      ? opticalTerm?.finalizedAt ?? null
                      : declaration?.finalizedAt ?? null
                    : receipt?.finalizedAt ?? null
              }
              readOnly={
                sessionEnded ||
                (view.documentType === 'prescription'
                  ? Boolean(
                      ((view.prescriptionKind ?? 'linked') === 'manual'
                        ? manualPrescription?.finalizedAt
                        : linkedPrescription?.finalizedAt) || !canRx,
                    )
                  : view.documentType === 'declaration'
                    ? !canDecl ||
                      Boolean(
                        view.declarationVariant === 'optical_responsibility'
                          ? opticalTerm?.finalizedAt
                          : declaration?.finalizedAt,
                      )
                    : !canReceipt)
              }
              allowAddendum={
                view.documentType === 'prescription' &&
                canEditClinicalDocumentType(
                  resolveClinicalDocumentAccessMode(isSecretariado, false),
                  'prescription',
                  prescriptionAccess,
                )
              }
              addendumRootId={
                view.documentType === 'prescription'
                  ? (view.prescriptionKind ?? 'linked') === 'manual'
                    ? manualPrescription?.rootId ?? null
                    : linkedPrescription?.rootId ?? null
                  : null
              }
              initialParentId={
                view.documentType === 'prescription'
                  ? (view.prescriptionKind ?? 'linked') === 'manual'
                    ? manualPrescription?.parentId ?? null
                    : linkedPrescription?.parentId ?? null
                  : null
              }
              rxFieldsLocked={
                view.documentType === 'prescription' &&
                (view.prescriptionKind ?? 'linked') === 'linked'
              }
              enableAutosave={!sessionEnded}
              onAutosaveStatus={handleAutosaveStatus}
              onSaved={handleDocumentDraftCreated}
            />
            </ClinicalFichaExportHeaderProvider>
            {view.documentType === 'prescription' ? (
              <ClinicalVersionHistory
                versions={
                  ((view.prescriptionKind ?? 'linked') === 'manual'
                    ? manualPrescription?.versions
                    : linkedPrescription?.versions) ?? []
                }
                activeVersionId={
                  ((view.prescriptionKind ?? 'linked') === 'manual'
                    ? manualPrescription?.id
                    : linkedPrescription?.id) ?? null
                }
                source="document"
              />
            ) : null}
          </div>
        ) : null}
      </AtendimentoShell>

      {showEndModal ? (
        <FinalizeConsultationBillingModal
          request={request}
          heading="Encerrar atendimento"
          submitLabel="Encerrar e registrar"
          initialReturnReminderOptions={returnReminderOptions}
          submitBilling={async (payload: FinalizeConsultationSubmitPayload) => {
            await flushClinicalAutosaves()
            return endSessionAndMarkDone(
              request.id,
              payload.billing,
              payload.returnIntervalMonths !== undefined
                ? { intervalMonths: payload.returnIntervalMonths }
                : undefined,
            )
          }}
          onClose={() => setShowEndModal(false)}
          onSuccess={() => {
            const endedAt = new Date().toISOString()
            setEndedAtOptimistic(endedAt)
            setLiveRequest((prev) => ({
              ...prev,
              session_ended_at: endedAt,
              status: 'done',
            }))
            publishAttendanceLiveEvent({ type: 'ended', bookingId: request.id })
            // Destino já carrega dados frescos — sem refresh da tela atual (mais lento).
            router.push(
              patientWorkspaceUrl({
                clientKey: clientKeyFromBooking(request),
                bookingId: request.id,
              }),
            )
          }}
        />
      ) : null}

      {showPaymentModal ? (
        <ConsultationPaymentModal
          request={liveRequest}
          onClose={() => setShowPaymentModal(false)}
          onSuccess={(payload) => {
            if (payload?.billing) {
              setLiveRequest((prev) => ({
                ...prev,
                ...inputToConsultationBilling(payload.billing),
              }))
            }
            setShowPaymentModal(false)
            router.refresh()
          }}
        />
      ) : null}
    </>
  )
}
