'use client'

import { useState, useEffect, useTransition } from 'react'
import { useAsyncAction } from '@/hooks/useAsyncAction'
import {
  CheckCircle2, Loader2, UserCircle2,
  CalendarDays, Phone, MapPin, CalendarRange,
  MessageSquare, AlertCircle,
  UserRound, X, ShieldCheck, ShieldOff, Cake, Home,
  Handshake,
  Play, Square, Clock, Radio, UserCheck, BellRing,
} from 'lucide-react'
import { useRouter } from 'next/navigation'
import type { BookingRequest } from '@/lib/actions/booking-request'
import {
  checkIn,
  endSession,
  endSessionAndMarkDone,
} from '@/lib/actions/booking-request'
import { publishAttendanceLiveEvent } from '@/lib/booking/attendance-live-broadcast'
import { sendBookingReminderAction } from '@/lib/actions/booking-reminder'
import { resendBookingAcceptedWhatsAppAction } from '@/lib/actions/booking-confirmation-resend'
import { shouldOfferBookingConfirmationResend } from '@/lib/notifications/booking-confirmation-ui'
import { BookingConfirmationWhatsAppAlert } from '@/components/dashboard/BookingConfirmationWhatsAppAlert'
import type { PatientProntuario } from '@/lib/actions/prontuario'
import { RescheduleBookingModal } from '@/components/RescheduleBookingModal'
import {
  FinalizeConsultationBillingModal,
  type FinalizeConsultationSubmitPayload,
} from '@/components/FinalizeConsultationBillingModal'
import {
  ConsultationPaymentModal,
  ConsultationPaymentTrigger,
} from '@/components/ConsultationPaymentModal'
import {
  canRegisterConsultationBilling,
  inputToConsultationBilling,
} from '@/lib/consultation-billing'
import type { CheckoutReturnReminderOptions } from '@/lib/actions/return-reminders'
import { ConsultationReceiptPrompt } from '@/components/clinical-documents/ConsultationReceiptPrompt'
import type { ClinicalEditorContext } from '@/lib/actions/clinical-editor-context'
import { useLinkedDelegationNav } from '@/app/(dashboard)/LinkedDelegationNavContext'
import { formatRequestPhone } from '../requests/request-booking-utils'

// -- Helpers -------------------------------------------------------------------

function formatPhone(p: string) {
  let d = p.replace(/\D/g, '')
  if (d.startsWith('55') && (d.length === 12 || d.length === 13)) d = d.slice(2)
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return p
}

function formatDateLong(iso: string) {
  return new Date(iso + 'T00:00:00').toLocaleDateString('pt-BR', {
    weekday: 'long', day: '2-digit', month: 'long', year: 'numeric',
  })
}

function p2(n: number) { return String(n).padStart(2, '0') }

function formatElapsed(sec: number) {
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  return h > 0 ? `${p2(h)}:${p2(m)}:${p2(s)}` : `${p2(m)}:${p2(s)}`
}

function formatDuration(sec: number) {
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  if (h > 0) return `${h}h ${m}min`
  if (m > 0) return s > 0 ? `${m}min ${s}s` : `${m} minutos`
  return `${s} segundos`
}

function formatTimeHHMM(iso: string) {
  const d = new Date(iso)
  return `${p2(d.getHours())}:${p2(d.getMinutes())}`
}

// Derive elapsed seconds from a persisted session_started_at ISO string
function elapsedSec(startedAt: string): number {
  return Math.max(0, Math.floor((Date.now() - new Date(startedAt).getTime()) / 1000))
}

// -- Status config -------------------------------------------------------------

const STATUS_LABELS: Record<BookingRequest['status'], string> = {
  pending:   'Pendente',
  contacted: 'Contatado',
  scheduled: 'Agendado',
  cancelled: 'Cancelado',
  done:      'Concluido',
  late:      'Não Compareceu',
}

type StatusStyle = { dot: string; badge: string }

const STATUS_STYLES: Record<BookingRequest['status'], StatusStyle> = {
  pending: {
    dot:   'bg-yellow-400',
    badge: 'bg-yellow-50 text-yellow-700 border-yellow-200 dark:bg-yellow-900/20 dark:text-yellow-400 dark:border-yellow-800',
  },
  contacted: {
    dot:   'bg-blue-400',
    badge: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-900/20 dark:text-blue-400 dark:border-blue-800',
  },
  scheduled: {
    dot:   'bg-indigo-400',
    badge: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-900/20 dark:text-indigo-400 dark:border-indigo-800',
  },
  cancelled: {
    dot:   'bg-red-400',
    badge: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-900/20 dark:text-red-400 dark:border-red-800',
  },
  done: {
    dot:   'bg-green-400',
    badge: 'bg-green-50 text-green-700 border-green-200 dark:bg-green-900/20 dark:text-green-400 dark:border-green-800',
  },
  late: {
    dot:   'bg-rose-400',
    badge: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-900/20 dark:text-rose-400 dark:border-rose-800',
  },
}

// -- Session Panel -------------------------------------------------------------

type SessionPhase = 'idle' | 'checked_in' | 'running' | 'ended'

interface SessionPanelProps {
  bookingId: string
  billingRequest: BookingRequest
  patientName: string
  requestId: string
  preferredDate: string | null
  checkedInAt: string | null
  sessionStartedAt: string | null
  sessionEndedAt: string | null
  bookingStatus: BookingRequest['status']
  returnReminderOptions?: CheckoutReturnReminderOptions
  onCheckedIn: () => void
  onSessionStarted: () => void
  onSessionEnded: () => void
  onStatusChange: (s: BookingRequest['status']) => void
  onBillingCharged?: () => void
  onBillingSaved?: (payload?: FinalizeConsultationSubmitPayload) => void
}

export function SessionPanel({
  bookingId,
  billingRequest: billingRequestFromProps,
  patientName,
  requestId,
  preferredDate,
  checkedInAt,
  sessionStartedAt,
  sessionEndedAt,
  bookingStatus,
  returnReminderOptions,
  onCheckedIn,
  onSessionStarted,
  onSessionEnded,
  onStatusChange,
  onBillingCharged,
  onBillingSaved,
}: SessionPanelProps) {
  const router = useRouter()
  // Derive the initial phase from persisted DB values
  const initialPhase: SessionPhase =
    sessionEndedAt ? 'ended'
    : sessionStartedAt ? 'running'
    : checkedInAt ? 'checked_in'
    : 'idle'

  const [phase, setPhase] = useState<SessionPhase>(initialPhase)
  const [elapsed, setElapsed] = useState<number>(() =>
    sessionStartedAt && !sessionEndedAt ? elapsedSec(sessionStartedAt) : 0
  )
  const [checkedIn, setCheckedIn] = useState<string | null>(checkedInAt)
  const [startedAt, setStartedAt] = useState<string | null>(sessionStartedAt)
  const [endedAt, setEndedAt]     = useState<string | null>(sessionEndedAt)

  const [sessionError, setSessionError] = useState<string | null>(null)
  const [isPendingCheckIn, startCheckInTransition] = useTransition()
  const isPendingStart = false
  const [showEndBillingModal, setShowEndBillingModal] = useState(false)
  const [showPaymentModal, setShowPaymentModal] = useState(false)
  const billingRequest = billingRequestFromProps

  // Live ticker when running
  useEffect(() => {
    if (phase !== 'running' || !startedAt) return
    const id = window.setInterval(() => setElapsed(elapsedSec(startedAt)), 1000)
    return () => window.clearInterval(id)
  }, [phase, startedAt])

  // Reschedule modal
  const [showRescheduleModal, setShowRescheduleModal] = useState(false)

  const canReschedule =
    bookingStatus !== 'cancelled' &&
    bookingStatus !== 'done' &&
    phase === 'idle'

  function handleCheckIn() {
    setSessionError(null)
    startCheckInTransition(async () => {
      const res = await checkIn(bookingId)
      if (res.error) {
        setSessionError(res.error)
        return
      }
      const now = new Date().toISOString()
      setCheckedIn(now)
      setPhase('checked_in')
      onCheckedIn()
    })
  }

  function handleStart() {
    setSessionError(null)
    onSessionStarted()
  }

  function openEndBillingModal() {
    setSessionError(null)
    setShowEndBillingModal(true)
  }

  function completeEndAfterBilling() {
    const now = new Date().toISOString()
    setEndedAt(now)
    setPhase('ended')
    onSessionEnded()
    onStatusChange('done')
    router.refresh()
  }

  const finalSec = endedAt && startedAt
    ? Math.max(0, Math.floor((new Date(endedAt).getTime() - new Date(startedAt).getTime()) / 1000))
    : elapsed

  // Already done without a session (status manually set)
  if (bookingStatus === 'done' && phase === 'idle') return null

  // Cancelled
  if (bookingStatus === 'cancelled' && phase === 'idle') return null

  return (
    <div className="relative sticky top-0 -mx-8 -mt-8 z-40 overflow-visible">
      {/* Bar */}
      <div className="h-14 bg-surface/95 backdrop-blur-sm border-b border-outline-variant/20 shadow-sm">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-full flex items-center gap-3">

        {/* Phase icon + label */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${
            phase === 'running'    ? 'bg-primary/15' :
            phase === 'checked_in' ? 'bg-amber-100 dark:bg-amber-800/30' :
            phase === 'ended'      ? 'bg-green-100 dark:bg-green-800/30' :
            'bg-surface-container-highest'
          }`}>
            {phase === 'running' && (
              <span className="relative flex">
                <span className="absolute inline-flex h-full w-full rounded-full bg-primary opacity-60 animate-ping" />
                <Radio className="relative w-4 h-4 text-primary" />
              </span>
            )}
            {phase === 'checked_in' && <UserCheck className="w-4 h-4 text-amber-600 dark:text-amber-400" />}
            {phase === 'ended'      && <CheckCircle2 className="w-4 h-4 text-green-600 dark:text-green-400" />}
            {phase === 'idle'       && <Clock className="w-4 h-4 text-on-surface-variant" />}
          </div>
          <div className="hidden sm:flex flex-col leading-none gap-0.5">
            <span className={`text-[10px] font-bold uppercase tracking-widest ${
              phase === 'running'    ? 'text-primary' :
              phase === 'checked_in' ? 'text-amber-600 dark:text-amber-400' :
              phase === 'ended'      ? 'text-green-600 dark:text-green-400' :
              'text-on-surface-variant'
            }`}>
              {phase === 'idle'       && 'Atendimento'}
              {phase === 'checked_in' && 'Aguardando'}
              {phase === 'running'    && 'Em atendimento'}
              {phase === 'ended'      && 'Encerrado'}
            </span>
            <span className="text-xs font-semibold text-on-surface truncate max-w-[160px]">{patientName}</span>
          </div>
        </div>

        {/* Divider */}
        <div className="hidden sm:block w-px h-5 bg-outline-variant/40 shrink-0" />

        {/* Center: timer / status */}
        <div className="flex-1 flex items-center justify-center gap-3">
          {phase === 'running' && (
            <span className="text-xl font-bold tabular-nums text-primary tracking-tight">
              {formatElapsed(elapsed)}
            </span>
          )}
          {phase === 'ended' && (
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-green-600 dark:text-green-400">{formatDuration(finalSec)}</span>
              {startedAt && endedAt && (
                <span className="hidden sm:inline text-xs text-on-surface-variant">
                  {formatTimeHHMM(startedAt)} → {formatTimeHHMM(endedAt)}
                </span>
              )}
            </div>
          )}
          {phase === 'checked_in' && checkedIn && (
            <span className="hidden sm:inline text-xs text-on-surface-variant">
              Check-in às {formatTimeHHMM(checkedIn)}
            </span>
          )}
        </div>

        {/* Error */}
        {sessionError && (
          <span className="hidden md:flex items-center gap-1.5 text-xs text-error shrink-0">
            <AlertCircle className="w-3.5 h-3.5" />
            {sessionError}
          </span>
        )}

        {/* Action buttons */}
        <div className="flex items-center gap-2 shrink-0">
          {phase !== 'ended' && (
            <ConsultationPaymentTrigger
              request={billingRequest}
              compact
              onClick={() => setShowPaymentModal(true)}
            />
          )}
          {phase === 'idle' && (
            <>
              <button
                type="button"
                disabled={isPendingCheckIn}
                onClick={handleCheckIn}
                className="flex items-center gap-1.5 rounded-xl bg-amber-500 text-white font-semibold px-3.5 h-9 text-sm hover:bg-amber-600 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-sm shadow-amber-500/20"
              >
                {isPendingCheckIn ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserCheck className="w-3.5 h-3.5" />}
                <span className="hidden sm:inline">{isPendingCheckIn ? 'Registrando...' : 'Check-in'}</span>
              </button>
              <button
                type="button"
                disabled={isPendingStart}
                onClick={handleStart}
                className="flex items-center gap-1.5 rounded-xl bg-primary text-on-primary font-semibold px-3.5 h-9 text-sm hover:opacity-90 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-sm shadow-primary/20"
              >
                {isPendingStart ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5 fill-on-primary" />}
                <span className="hidden sm:inline">{isPendingStart ? 'Aguarde...' : 'Iniciar'}</span>
              </button>
            </>
          )}
          {phase === 'checked_in' && (
            <button
              type="button"
              disabled={isPendingStart}
              onClick={handleStart}
              className="flex items-center gap-1.5 rounded-xl bg-primary text-on-primary font-semibold px-3.5 h-9 text-sm hover:opacity-90 active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-sm shadow-primary/20"
            >
              {isPendingStart ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Play className="w-3.5 h-3.5 fill-on-primary" />}
              <span className="hidden sm:inline">{isPendingStart ? 'Iniciando...' : 'Iniciar atendimento'}</span>
            </button>
          )}
          {phase === 'running' && (
            <button
              type="button"
              onClick={openEndBillingModal}
              className="flex items-center gap-1.5 rounded-xl bg-surface-container-highest border border-outline-variant/60 text-on-surface font-semibold px-3.5 h-9 text-sm hover:bg-error-container/30 hover:text-error hover:border-error/40 active:scale-[0.98] transition-all cursor-pointer"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
              <span className="hidden sm:inline">Encerrar</span>
            </button>
          )}
          {phase === 'ended' && (
            <div className="flex items-center gap-1.5 text-green-600 dark:text-green-400">
              <CheckCircle2 className="w-4 h-4" />
              <span className="text-xs font-semibold hidden sm:inline">Concluído</span>
            </div>
          )}

          {/* Reagendar */}
          {canReschedule && (
            <>
              <div className="w-px h-5 bg-outline-variant/40 shrink-0" />
              <button
                type="button"
                onClick={() => setShowRescheduleModal(true)}
                className="flex items-center gap-1.5 rounded-xl px-3.5 h-9 text-sm font-semibold transition-all cursor-pointer bg-surface-container-highest/60 border border-outline-variant/40 text-on-surface-variant hover:text-primary hover:bg-surface-container-highest"
              >
                <CalendarRange className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Reagendar</span>
              </button>
            </>
          )}
        </div>

      </div>
      </div>

      {showRescheduleModal && canReschedule ? (
        <RescheduleBookingModal
          request={billingRequest}
          mode="reschedule-only"
          onClose={() => setShowRescheduleModal(false)}
          onRescheduled={() => {
            setShowRescheduleModal(false)
            router.refresh()
          }}
        />
      ) : null}

      {showPaymentModal ? (
        <ConsultationPaymentModal
          request={billingRequest}
          onClose={() => setShowPaymentModal(false)}
          onSuccess={(payload) => {
            setShowPaymentModal(false)
            onBillingSaved?.(payload)
            onBillingCharged?.()
            router.refresh()
          }}
        />
      ) : null}

      {showEndBillingModal ? (
        <FinalizeConsultationBillingModal
          request={billingRequest}
          heading="Encerrar atendimento"
          submitLabel="Encerrar e registrar"
          initialReturnReminderOptions={returnReminderOptions}
          submitBilling={(payload) =>
            endSessionAndMarkDone(
              bookingId,
              payload.billing,
              payload.returnIntervalMonths !== undefined
                ? { intervalMonths: payload.returnIntervalMonths }
                : undefined,
            )
          }
          onClose={() => setShowEndBillingModal(false)}
          onSuccess={(payload) => {
            publishAttendanceLiveEvent({ type: 'ended', bookingId })
            setShowEndBillingModal(false)
            completeEndAfterBilling()
            if (
              payload?.billing?.wasCharged &&
              payload.billing.amountCents != null &&
              payload.billing.amountCents > 0
            ) {
              onBillingCharged?.()
            }
          }}
        />
      ) : null}
    </div>
  )
}

// -- Component -----------------------------------------------------------------

interface Props {
  request: BookingRequest
  sessionProfessionalId: string | null
  prontuarios: PatientProntuario[]
  businessId: string
  returnReminderOptions: CheckoutReturnReminderOptions
  clinicalEditorContext: ClinicalEditorContext | null
  patientBirthDate?: string | null
  patientOccupation?: string | null
  patientCpf?: string | null
  canUseClinicalPrescription?: boolean
}

function mergeBillingIntoRequest(
  req: BookingRequest,
  payload?: FinalizeConsultationSubmitPayload,
): BookingRequest {
  if (!payload?.billing) return req
  return { ...req, ...inputToConsultationBilling(payload.billing) }
}

export function ScheduleDetailClient({
  request,
  sessionProfessionalId,
  prontuarios: _prontuarios,
  businessId,
  returnReminderOptions,
  clinicalEditorContext,
  patientBirthDate: _patientBirthDate,
  patientOccupation: _patientOccupation,
  patientCpf,
  canUseClinicalPrescription: _canUseClinicalPrescription = false,
}: Props) {
  const router = useRouter()
  const { isTempProfessional: _isTempProfessional } = useLinkedDelegationNav()

  const [liveRequest, setLiveRequest] = useState(request)

  useEffect(() => {
    setLiveRequest(request)
  }, [request])

  const [status, setStatus]               = useState(request.status)
  const [showClientData, setShowClientData] = useState(false)
  const [reminderFeedback, setReminderFeedback] = useState<string | null>(null)
  const [confirmationFeedback, setConfirmationFeedback] = useState<string | null>(null)
  const { isPending: reminderPending, run: runReminderAction } = useAsyncAction()
  const { isPending: confirmationPending, run: runConfirmationAction } = useAsyncAction()

  // Session state — kept in sync with server via router.refresh()
  const [checkedInAt,      setCheckedInAt]      = useState(request.checked_in_at)
  const [sessionStartedAt, setSessionStartedAt] = useState(request.session_started_at)
  const [sessionEndedAt,   setSessionEndedAt]   = useState(request.session_ended_at)
  const [showPaymentModal, setShowPaymentModal] = useState(false)
  const [showReceiptPrompt, setShowReceiptPrompt] = useState(false)

  const initials = request.patient_name
    .split(' ').filter(Boolean).slice(0, 2).map(n => n[0]).join('').toUpperCase()

  const style = STATUS_STYLES[status]
  const isDataHidden = request.patient_phone === 'Dados ocultados pelo paciente'
  const canRemind = status !== 'cancelled' && status !== 'done' && Boolean(request.preferred_date)
  const canResendConfirmation = shouldOfferBookingConfirmationResend({ ...request, status })

  function handleSendReminder() {
    if (!canRemind) return
    void runReminderAction(async () => {
      setReminderFeedback(null)
      setConfirmationFeedback(null)
      const res = await sendBookingReminderAction(request.id)
      setReminderFeedback(res.error ? res.error : 'Lembrete enviado com sucesso.')
    })
  }

  function handleResendConfirmation() {
    if (!canResendConfirmation) return
    void runConfirmationAction(async () => {
      setReminderFeedback(null)
      setConfirmationFeedback(null)
      const res = await resendBookingAcceptedWhatsAppAction(request.id)
      setConfirmationFeedback(res.error ? res.error : 'Confirmação reenviada com sucesso.')
      if (!res.error) router.refresh()
    })
  }

  // Whether we can start a new session: only if not cancelled/done and no session ended yet
  const canStartSession = status !== 'cancelled' && status !== 'done' && !sessionEndedAt
  const showSessionBar = canStartSession || !!sessionStartedAt

  function handleBillingSaved(payload?: FinalizeConsultationSubmitPayload) {
    setLiveRequest((prev) => mergeBillingIntoRequest(prev, payload))
  }

  return (
    <>

      <div className={showSessionBar ? 'min-h-14' : undefined}>
        {showSessionBar ? (
          <SessionPanel
          bookingId={request.id}
          billingRequest={liveRequest}
          patientName={request.patient_name}
          requestId={request.id}
          preferredDate={request.preferred_date ?? null}
          checkedInAt={checkedInAt}
          sessionStartedAt={sessionStartedAt}
          sessionEndedAt={sessionEndedAt}
          bookingStatus={status}
          returnReminderOptions={returnReminderOptions}
          onCheckedIn={() => {
            setCheckedInAt(new Date().toISOString())
            router.refresh()
          }}
          onSessionStarted={() => {
            setSessionStartedAt(new Date().toISOString())
            setSessionEndedAt(null)
            router.push(`/p/atendimento/${request.id}`)
          }}
          onSessionEnded={() => {
            setSessionEndedAt(new Date().toISOString())
            router.refresh()
          }}
          onStatusChange={setStatus}
          onBillingCharged={() => setShowReceiptPrompt(true)}
          onBillingSaved={handleBillingSaved}
          />
        ) : null}
      </div>

      <div className="mx-auto w-full max-w-[1400px] pb-12">

      {/* Client data modal */}
      {showClientData && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4 bg-black/50 backdrop-blur-sm"
          onClick={() => setShowClientData(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-outline-variant/40 bg-surface shadow-xl overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 border-b border-outline-variant/30">
              <div className="flex items-center gap-2">
                {isDataHidden
                  ? <ShieldOff className="w-4 h-4 text-error" />
                  : <ShieldCheck className="w-4 h-4 text-green-500" />
                }
                <span className="text-sm font-bold text-on-surface">Dados compartilhados pelo paciente</span>
              </div>
              <button
                type="button"
                onClick={() => setShowClientData(false)}
                className="text-on-surface-variant hover:text-on-surface transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Consent notice */}
            {isDataHidden && (
              <div className="mx-5 mt-4 flex items-start gap-2 rounded-xl border border-error/30 bg-error-container/20 px-4 py-3 text-xs text-error">
                <ShieldOff className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                O paciente revogou o consentimento de compartilhamento. Dados de contato estão ocultos.
              </div>
            )}

            {/* Data rows */}
            <div className="px-5 py-4 divide-y divide-outline-variant/20">
              <div className="flex items-center gap-3 py-3">
                <UserRound className="w-4 h-4 text-on-surface-variant shrink-0" />
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-outline mb-0.5">Nome</p>
                  <p className="text-sm text-on-surface font-medium">{request.patient_name}</p>
                </div>
              </div>
              <div className="flex items-center gap-3 py-3">
                <Phone className="w-4 h-4 text-on-surface-variant shrink-0" />
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-outline mb-0.5">Telefone</p>
                  <p className={`text-sm font-medium ${isDataHidden ? 'text-on-surface-variant italic' : 'text-on-surface'}`}>
                    {isDataHidden ? 'Oculto' : formatRequestPhone(request.patient_phone, request.contact_phone_available)}
                  </p>
                </div>
              </div>

              {(request.notes || !isDataHidden) && (
                <div className="flex items-start gap-3 py-3">
                  <MessageSquare className="w-4 h-4 text-on-surface-variant shrink-0 mt-0.5" />
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-widest text-outline mb-0.5">Observações</p>
                    <p className={`text-sm ${isDataHidden ? 'text-on-surface-variant italic' : 'text-on-surface leading-relaxed'}`}>
                      {isDataHidden ? 'Oculto' : (request.notes ?? 'Sem observações')}
                    </p>
                  </div>
                </div>
              )}
              {request.patient_convenio != null &&
                request.patient_convenio !== '' &&
                !isDataHidden && (
                  <div className="flex items-start gap-3 py-3">
                    <Handshake className="w-4 h-4 text-on-surface-variant shrink-0 mt-0.5" />
                    <div>
                      <p className="text-[10px] font-semibold uppercase tracking-widest text-outline mb-0.5">Convênio</p>
                      <p className="text-sm text-on-surface leading-relaxed">{request.patient_convenio}</p>
                    </div>
                  </div>
                )}
              {!isDataHidden && request.patient_birth_date && (
                <div className="flex items-center gap-3 py-3">
                  <Cake className="w-4 h-4 text-on-surface-variant shrink-0" />
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-widest text-outline mb-0.5">Data de nascimento</p>
                    <p className="text-sm text-on-surface font-medium">
                      {new Date(request.patient_birth_date + 'T00:00:00').toLocaleDateString('pt-BR')}
                    </p>
                  </div>
                </div>
              )}
              {!isDataHidden && (request.patient_address_logradouro || request.patient_address_cidade) && (
                <div className="flex items-start gap-3 py-3">
                  <Home className="w-4 h-4 text-on-surface-variant shrink-0 mt-0.5" />
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-widest text-outline mb-0.5">Endereço</p>
                    <p className="text-sm text-on-surface leading-relaxed">
                      {[request.patient_address_logradouro, request.patient_address_numero].filter(Boolean).join(', ')}
                      {request.patient_address_complemento && (
                        <span className="text-on-surface-variant"> — {request.patient_address_complemento}</span>
                      )}
                      {request.patient_address_bairro && (
                        <><br /><span>{request.patient_address_bairro}</span></>
                      )}
                      {(request.patient_address_cidade || request.patient_address_estado) && (
                        <><br /><span>{[request.patient_address_cidade, request.patient_address_estado].filter(Boolean).join(' — ')}</span></>
                      )}
                      {request.patient_address_cep && (
                        <><br /><span className="font-mono text-xs text-on-surface-variant">CEP {request.patient_address_cep}</span></>
                      )}
                    </p>
                  </div>
                </div>
              )}
            </div>

            <div className="px-5 pb-5">
              <button
                type="button"
                onClick={() => setShowClientData(false)}
                className="w-full rounded-xl bg-surface-container-highest/60 hover:bg-surface-container-highest py-2.5 text-sm font-semibold text-on-surface transition-colors cursor-pointer"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}


      {/* ── Cliente (horizontal) + ficha (largura total) ── */}
      <div className="flex flex-col gap-4">

        {/* Barra do paciente */}
        <div className="rounded-2xl border border-outline-variant/30 bg-surface-container-low overflow-hidden shadow-sm">
          <div className="flex flex-col gap-4 p-4 sm:p-5 lg:flex-row lg:items-center">
            {/* Identidade */}
            <div className="flex min-w-0 shrink-0 items-center gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-base font-bold text-primary select-none sm:h-14 sm:w-14 sm:rounded-2xl sm:text-lg">
                {initials}
              </div>
              <div className="min-w-0">
                <div className="mb-1 flex flex-wrap items-center gap-2">
                  <h1 className="truncate text-sm font-bold text-on-surface sm:text-base">
                    {request.patient_name}
                  </h1>
                  <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${style.badge}`}>
                    <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
                    {STATUS_LABELS[status]}
                  </span>
                </div>
                <p className="flex items-center gap-1.5 text-xs text-on-surface-variant">
                  <Phone className="h-3 w-3 shrink-0" />
                  {formatRequestPhone(request.patient_phone, request.contact_phone_available)}
                </p>
              </div>
            </div>

            <div className="hidden h-10 w-px shrink-0 bg-outline-variant/30 lg:block" />

            {/* Dados do agendamento */}
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-2 text-xs text-on-surface">
              {request.preferred_date && (
                <div className="flex items-center gap-1.5">
                  <CalendarDays className="h-3.5 w-3.5 shrink-0 text-primary/60" />
                  <span className="capitalize leading-snug">
                    {formatDateLong(request.preferred_date)}
                    {request.preferred_time && (
                      <span className="font-semibold"> · {request.preferred_time.slice(0, 5)}</span>
                    )}
                  </span>
                </div>
              )}
              {request.service_name && (
                <div className="flex items-center gap-1.5">
                  <span className="font-medium text-on-surface-variant">Serviço:</span>
                  <span>{request.service_name}</span>
                </div>
              )}
              {request.professional_name && (
                <div className="flex items-center gap-1.5">
                  <UserCircle2 className="h-3.5 w-3.5 shrink-0 text-primary/60" />
                  <span>{request.professional_name}</span>
                </div>
              )}
              {request.location_name && (
                <div className="flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-primary/60" />
                  <span>{request.location_name}</span>
                </div>
              )}
              {request.patient_convenio && (
                <div className="flex items-center gap-1.5">
                  <Handshake className="h-3.5 w-3.5 shrink-0 text-primary/60" />
                  <span className="text-on-surface-variant">{request.patient_convenio}</span>
                </div>
              )}
            </div>

            {/* Ações */}
            <div className="flex shrink-0 flex-wrap items-center gap-2 lg:ml-auto">
              <button
                type="button"
                onClick={() => setShowClientData(true)}
                className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-primary/15 bg-primary/8 px-3 py-2 text-xs font-semibold text-primary transition-colors hover:bg-primary/15"
              >
                <UserRound className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Dados completos</span>
                <span className="sm:hidden">Dados</span>
              </button>
              {canRegisterConsultationBilling(status) && (
                <ConsultationPaymentTrigger
                  request={liveRequest}
                  compact
                  onClick={() => setShowPaymentModal(true)}
                />
              )}
              {canRemind && (
                <button
                  type="button"
                  onClick={handleSendReminder}
                  disabled={reminderPending}
                  className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-outline-variant/30 bg-surface-container-highest/60 px-3 py-2 text-xs font-semibold text-on-surface transition-colors hover:bg-surface-container-highest disabled:opacity-50"
                >
                  {reminderPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <BellRing className="h-3.5 w-3.5" />
                  )}
                  <span className="hidden sm:inline">Lembrete</span>
                </button>
              )}
              {canResendConfirmation && (
                <button
                  type="button"
                  onClick={handleResendConfirmation}
                  disabled={confirmationPending}
                  className="flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-outline-variant/30 bg-surface-container-highest/60 px-3 py-2 text-xs font-semibold text-on-surface transition-colors hover:bg-surface-container-highest disabled:opacity-50"
                >
                  {confirmationPending ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  )}
                  <span className="hidden sm:inline">Reenviar confirmação</span>
                </button>
              )}
            </div>
          </div>

          {canResendConfirmation && (
            <div className="border-t border-outline-variant/20 px-4 py-2 sm:px-5">
              <BookingConfirmationWhatsAppAlert failed />
            </div>
          )}

          {(reminderFeedback || confirmationFeedback) && (
            <p className="border-t border-outline-variant/20 px-4 py-2 text-[11px] leading-snug text-on-surface-variant sm:px-5">
              {reminderFeedback ?? confirmationFeedback}
            </p>
          )}

          {request.notes && (
            <div className="flex items-start gap-2 border-t border-outline-variant/20 bg-surface-container-highest/30 px-4 py-2.5 text-xs text-on-surface-variant sm:px-5">
              <MessageSquare className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary/60" />
              <span className="italic leading-relaxed">{request.notes}</span>
            </div>
          )}
        </div>

        {/* Entrada do modo atendimento (caixa) */}
        <div className="rounded-2xl border border-primary/20 bg-primary/5 p-5 sm:p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="text-sm font-bold text-on-surface">Atendimento clínico</p>
              <p className="mt-1 text-sm text-on-surface-variant">
                {sessionEndedAt
                  ? 'Consulte ficha, documentos e prontuários deste atendimento.'
                  : sessionStartedAt
                    ? 'Continue a ficha, receita, declaração, recibo e prontuários em modo foco.'
                    : 'Inicie a sessão acima e entre no modo atendimento para preencher documentos.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => router.push(`/p/atendimento/${request.id}`)}
              disabled={status === 'cancelled'}
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-bold text-on-primary shadow-sm transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Play className="h-4 w-4" />
              {sessionEndedAt
                ? 'Ver atendimento'
                : sessionStartedAt
                  ? 'Continuar atendimento'
                  : 'Entrar no atendimento'}
            </button>
          </div>
        </div>

        {showReceiptPrompt &&
        clinicalEditorContext &&
        request.business_patient_id &&
        request.professional_id ? (
          <ConsultationReceiptPrompt
            businessId={businessId}
            businessPatientId={request.business_patient_id}
            professionalId={request.professional_id}
            patientName={request.patient_name}
            patientCpf={patientCpf}
            billingAmountCents={liveRequest.billing_amount_cents}
            serviceName={request.service_name}
            editorContext={clinicalEditorContext}
            onDismiss={() => setShowReceiptPrompt(false)}
          />
        ) : null}
      </div>

      </div>

      {showPaymentModal ? (
        <ConsultationPaymentModal
          request={liveRequest}
          onClose={() => setShowPaymentModal(false)}
          onSuccess={(payload) => {
            setShowPaymentModal(false)
            handleBillingSaved(payload)
            setShowReceiptPrompt(true)
            router.refresh()
          }}
        />
      ) : null}
    </>
  )
}
