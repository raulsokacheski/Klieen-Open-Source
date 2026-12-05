'use client'

import { useEffect, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useAsyncAction } from '@/hooks/useAsyncAction'
import {
  updateBookingRequestStatus,
  type BookingRequest,
} from '@/lib/actions/booking-request'
import { sendBookingReminderAction } from '@/lib/actions/booking-reminder'
import { resendBookingAcceptedWhatsAppAction } from '@/lib/actions/booking-confirmation-resend'
import { shouldOfferBookingConfirmationResend } from '@/lib/notifications/booking-confirmation-ui'
import { BookingConfirmationWhatsAppAlert } from '@/components/dashboard/BookingConfirmationWhatsAppAlert'
import { ActionConfirmDialog } from '@/components/dashboard/ActionConfirmDialog'
import { RescheduleBookingModal } from '@/components/RescheduleBookingModal'
import { BookingPatientContactModal } from '@/components/dashboard/BookingPatientContactModal'
import {
  ConsultationPaymentModal,
} from '@/components/ConsultationPaymentModal'
import {
  billingStatusSummary,
  BILLING_STATUS_SUMMARY_LABELS,
  canRegisterConsultationBilling,
} from '@/lib/consultation-billing'
import { formatRequestPhone } from '../requests/request-booking-utils'
import { patientWorkspaceUrlFromBooking } from '@/lib/patients/patient-workspace-url'
import { BOOKING_IN_SESSION_LABEL, BOOKING_PAUSED_LABEL, BOOKING_PRE_READY_LABEL, isBookingInSession, isBookingPaused, isBookingPreAttendanceReady } from '@/lib/booking/booking-waiting-state'
import { bookingSessionCtaLabel } from '@/app/(dashboard)/p/dashboard/agenda/booking-popup-utils'
import {
  Phone,
  Calendar as CalendarIcon,
  User,
  Loader2,
  CalendarPlus,
  Stethoscope,
  FileText,
  CheckCircle2,
  BellRing,
  Wallet,
  X,
  Pencil,
} from 'lucide-react'

export function formatBookingDate(d: string | null) {
  if (!d) return null
  const [y, m, day] = d.split('-')
  return `${day}/${m}/${y}`
}

function formatPhone(p: string) {
  let dig = p.replace(/\D/g, '')
  if (dig.startsWith('55') && (dig.length === 12 || dig.length === 13)) dig = dig.slice(2)
  if (dig.length === 11) return `(${dig.slice(0, 2)}) ${dig.slice(2, 7)}-${dig.slice(7)}`
  if (dig.length === 10) return `(${dig.slice(0, 2)}) ${dig.slice(2, 6)}-${dig.slice(6)}`
  return p
}

function getInitials(name: string) {
  return name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0])
    .join('')
    .toUpperCase()
}

const STATUS_META = {
  pending: {
    label: 'Pendente',
    className: 'bg-error-container/30 text-error',
    dot: 'bg-error',
    cardTint:
      'border-l-[4px] border-error bg-error-container/[0.14] dark:bg-error-container/[0.18]',
  },
  contacted: {
    label: 'Contatado',
    className: 'bg-tertiary-container/40 text-tertiary',
    dot: 'bg-tertiary',
    cardTint:
      'border-l-[4px] border-tertiary bg-tertiary-container/[0.18] dark:bg-tertiary-container/[0.22]',
  },
  scheduled: {
    label: 'Agendado',
    className: 'bg-primary-fixed/25 text-primary',
    dot: 'bg-primary',
    cardTint:
      'border-l-[4px] border-primary bg-primary-fixed/[0.18] dark:bg-primary-fixed/[0.14]',
  },
  done: {
    label: 'Concluído',
    className: 'bg-secondary-container/40 text-secondary',
    dot: 'bg-secondary',
    cardTint:
      'border-l-[4px] border-green-600 dark:border-green-500 bg-green-500/[0.08] dark:bg-green-900/25',
  },
  cancelled: {
    label: 'Cancelado',
    className: 'bg-surface-container-high text-outline',
    dot: 'bg-outline',
    cardTint:
      'border-l-[4px] border-outline-variant bg-surface-container-high/90 opacity-[0.92]',
  },
  late: {
    label: 'Não compareceu',
    className: 'bg-error-container/30 text-error',
    dot: 'bg-error',
    cardTint:
      'border-l-[4px] border-rose-600 dark:border-rose-500 bg-rose-500/[0.08] dark:bg-rose-950/30',
  },
}

const IN_SESSION_META = {
  label: BOOKING_IN_SESSION_LABEL,
  className: 'bg-secondary-container/50 text-secondary',
  dot: 'bg-secondary animate-pulse',
  cardTint:
    'border-l-[4px] border-secondary bg-secondary-container/35 dark:bg-secondary/15',
}

const PAUSED_META = {
  label: BOOKING_PAUSED_LABEL,
  className: 'bg-surface-container-high text-on-surface-variant',
  dot: 'bg-outline',
  cardTint:
    'border-l-[4px] border-outline-variant bg-surface-container-low/90',
}

const PRE_READY_META = {
  label: BOOKING_PRE_READY_LABEL,
  className: 'bg-primary/10 text-primary',
  dot: 'bg-primary',
  cardTint: 'border-l-[4px] border-primary bg-primary/5',
}

function buildMetaLine(request: BookingRequest): string {
  const parts: string[] = [formatRequestPhone(request.patient_phone, request.contact_phone_available)]
  if (request.preferred_date) {
    const dateStr = formatBookingDate(request.preferred_date)
    if (dateStr) {
      parts.push(
        request.preferred_time
          ? `${dateStr} ${request.preferred_time.slice(0, 5)}`
          : dateStr,
      )
    }
  }
  if (request.service_name) parts.push(request.service_name)
  if (request.professional_name) parts.push(request.professional_name)
  return parts.join(' · ')
}

function buildCompactMetaLine(request: BookingRequest): string {
  const parts: string[] = []
  if (request.preferred_date) {
    const dateStr = formatBookingDate(request.preferred_date)
    if (dateStr) {
      parts.push(
        request.preferred_time
          ? `${dateStr} ${request.preferred_time.slice(0, 5)}`
          : dateStr,
      )
    }
  }
  if (request.service_name) parts.push(request.service_name)
  return parts.join(' · ')
}

export function usePeriodBookingItem(request: BookingRequest) {
  const [displayRequest, setDisplayRequest] = useState(request)
  const [status, setStatus] = useState(request.status)
  const [isPending, startTransition] = useTransition()
  const { isPending: reminderPending, run: runReminderAction } = useAsyncAction()
  const { isPending: confirmationPending, run: runConfirmationAction } = useAsyncAction()
  const [showModal, setShowModal] = useState(false)
  const [showContactModal, setShowContactModal] = useState(false)
  const [contactModalMode, setContactModalMode] = useState<'view' | 'edit'>('edit')
  const [showPaymentModal, setShowPaymentModal] = useState(false)
  const [showCancelConfirm, setShowCancelConfirm] = useState(false)
  const [reminderFeedback, setReminderFeedback] = useState<string | null>(null)
  const [confirmationFeedback, setConfirmationFeedback] = useState<string | null>(null)
  const router = useRouter()

  useEffect(() => {
    setDisplayRequest(request)
    setStatus(request.status)
  }, [request])

  const performCancel = () => {
    if (isPending) return
    setStatus('cancelled')
    startTransition(async () => {
      const res = await updateBookingRequestStatus(request.id, 'cancelled')
      if (res.error) {
        setStatus(request.status)
        return
      }
      setShowCancelConfirm(false)
      router.refresh()
    })
  }

  const inSession = isBookingInSession(displayRequest)
  const preReady = isBookingPreAttendanceReady(displayRequest)
  const paused = isBookingPaused(displayRequest) && !preReady
  const meta = inSession
    ? IN_SESSION_META
    : preReady
      ? PRE_READY_META
      : paused
        ? PAUSED_META
        : (STATUS_META[status] ?? STATUS_META.pending)
  const canCancel = status !== 'cancelled' && status !== 'done' && !inSession && !paused && !preReady
  const canRemind = status !== 'cancelled' && status !== 'done'
  const canResendConfirmation = shouldOfferBookingConfirmationResend({ ...request, status })
  const showReschedule = status !== 'cancelled' && status !== 'done'
  const isDone = status === 'done'

  const handleSendReminder = () => {
    if (!canRemind) return
    void runReminderAction(async () => {
      setReminderFeedback(null)
      setConfirmationFeedback(null)
      const res = await sendBookingReminderAction(request.id)
      setReminderFeedback(res.error ? res.error : 'Lembrete enviado.')
    })
  }

  const handleResendConfirmation = () => {
    if (!canResendConfirmation) return
    void runConfirmationAction(async () => {
      setReminderFeedback(null)
      setConfirmationFeedback(null)
      const res = await resendBookingAcceptedWhatsAppAction(request.id)
      setConfirmationFeedback(res.error ? res.error : 'Confirmação reenviada.')
      if (!res.error) router.refresh()
    })
  }

  const isBusy = isPending || reminderPending || confirmationPending

  return {
    displayRequest,
    patchContact: (
      patch: Pick<BookingRequest, 'patient_name' | 'patient_phone' | 'patient_convenio' | 'notes'>,
    ) => {
      setDisplayRequest((prev) => ({ ...prev, ...patch }))
    },
    status,
    setStatus,
    isPending: isBusy,
    reminderPending,
    confirmationPending,
    meta,
    canCancel,
    canRemind,
    canResendConfirmation,
    showReschedule,
    isDone,
    inSession,
    sessionCtaLabel: bookingSessionCtaLabel({ ...request, status }),
    reminderFeedback,
    confirmationFeedback,
    showModal,
    setShowModal,
    showContactModal,
    setShowContactModal,
    contactModalMode,
    setContactModalMode,
    showPaymentModal,
    setShowPaymentModal,
    showCancelConfirm,
    setShowCancelConfirm,
    performCancel,
    handleSendReminder,
    handleResendConfirmation,
    router,
  }
}

type ItemState = ReturnType<typeof usePeriodBookingItem>

const ICON_BTN =
  'inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-outline-variant/40 bg-surface-container-lowest text-on-surface transition-colors hover:bg-surface-container-high cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed touch-manipulation'

function PeriodBookingModals({
  request,
  item,
}: {
  request: BookingRequest
  item: ItemState
}) {
  const {
    displayRequest,
    patchContact,
    status,
    setStatus,
    isPending,
    showModal,
    setShowModal,
    showContactModal,
    setShowContactModal,
    contactModalMode,
    showPaymentModal,
    setShowPaymentModal,
    showCancelConfirm,
    setShowCancelConfirm,
    performCancel,
    router,
  } = item

  return (
    <>
      <ActionConfirmDialog
        open={showCancelConfirm}
        title="Cancelar agendamento"
        description="Deseja realmente cancelar este agendamento?"
        confirmLabel="Sim, cancelar"
        isPending={isPending}
        titleId={`cancel-consulta-title-${request.id}`}
        onConfirm={performCancel}
        onCancel={() => setShowCancelConfirm(false)}
      />

      {showPaymentModal ? (
        <ConsultationPaymentModal
          request={displayRequest}
          onClose={() => setShowPaymentModal(false)}
          onSuccess={() => {
            setShowPaymentModal(false)
            router.refresh()
          }}
        />
      ) : null}

      {showModal && (
        <RescheduleBookingModal
          request={{ ...displayRequest, status }}
          mode="reschedule-only"
          onClose={() => setShowModal(false)}
          onAccepted={() => {
            setStatus('scheduled')
            router.refresh()
          }}
          onRescheduled={() => {
            setStatus('scheduled')
            router.refresh()
          }}
        />
      )}

      {showContactModal ? (
        <BookingPatientContactModal
          request={displayRequest}
          initialMode={contactModalMode}
          onClose={() => setShowContactModal(false)}
          onSaved={patchContact}
        />
      ) : null}
    </>
  )
}

function PeriodBookingIconActions({
  request,
  item,
}: {
  request: BookingRequest
  item: ItemState
}) {
  const {
    status,
    isPending,
    reminderPending,
    confirmationPending,
    isDone,
    inSession,
    sessionCtaLabel,
    canCancel,
    canRemind,
    canResendConfirmation,
    showReschedule,
    setShowModal,
    setShowPaymentModal,
    setShowCancelConfirm,
    handleSendReminder,
    handleResendConfirmation,
    setShowContactModal,
    setContactModalMode,
  } = item

  const paymentSummary = canRegisterConsultationBilling(status)
    ? billingStatusSummary(request)
    : null
  const canEditContact = request.patient_phone !== 'Dados ocultados pelo paciente'

  return (
    <div className="flex w-full flex-wrap items-center gap-1.5">
      <Link
        href={patientWorkspaceUrlFromBooking(request)}
        title={isDone ? 'Ver dados' : sessionCtaLabel}
        className="inline-flex h-9 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-xl border border-primary/30 bg-primary-fixed/20 px-3 text-xs font-semibold text-primary cursor-pointer touch-manipulation sm:flex-none"
      >
        {isDone ? (
          <>
            <FileText className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Ver dados</span>
          </>
        ) : (
          <>
            <Stethoscope className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">{inSession ? 'Continuar' : 'Atender'}</span>
          </>
        )}
      </Link>
      {canEditContact && (
        <button
          type="button"
          title="Editar contato"
          aria-label="Editar contato"
          onClick={() => {
            setContactModalMode('edit')
            setShowContactModal(true)
          }}
          disabled={isPending}
          className={ICON_BTN}
        >
          <Pencil className="h-3.5 w-3.5" />
        </button>
      )}
      {paymentSummary && (
        <button
          type="button"
          title={
            paymentSummary === 'pending'
              ? 'Registrar pagamento'
              : `Pagamento: ${BILLING_STATUS_SUMMARY_LABELS[paymentSummary]}`
          }
          aria-label="Pagamento"
          onClick={() => setShowPaymentModal(true)}
          className={ICON_BTN}
        >
          <Wallet className="h-3.5 w-3.5" />
        </button>
      )}
      {showReschedule && (
        <button
          type="button"
          title="Reagendar"
          aria-label="Reagendar"
          onClick={() => setShowModal(true)}
          disabled={isPending}
          className={ICON_BTN}
        >
          <CalendarPlus className="h-3.5 w-3.5" />
        </button>
      )}
      {canRemind && (
        <button
          type="button"
          title="Enviar lembrete"
          aria-label="Enviar lembrete"
          onClick={handleSendReminder}
          disabled={reminderPending || isPending}
          className={ICON_BTN}
        >
          {reminderPending ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <BellRing className="h-3.5 w-3.5" />
          )}
        </button>
      )}
      {canResendConfirmation && (
        <button
          type="button"
          title="Reenviar confirmação"
          aria-label="Reenviar confirmação"
          onClick={handleResendConfirmation}
          disabled={confirmationPending || isPending}
          className={ICON_BTN}
        >
          {confirmationPending ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <CheckCircle2 className="h-3.5 w-3.5" />
          )}
        </button>
      )}
      {canCancel && (
        <button
          type="button"
          title="Cancelar"
          aria-label="Cancelar"
          onClick={() => setShowCancelConfirm(true)}
          disabled={isPending}
          className={`${ICON_BTN} border-error/25 text-error hover:bg-error-container/20`}
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  )
}

function PeriodBookingActions({
  request,
  item,
  compact = false,
}: {
  request: BookingRequest
  item: ItemState
  compact?: boolean
}) {
  const {
    status,
    isPending,
    reminderPending,
    confirmationPending,
    isDone,
    sessionCtaLabel,
    canRemind,
    canResendConfirmation,
    showReschedule,
    reminderFeedback,
    confirmationFeedback,
    setShowModal,
    setShowPaymentModal,
    setShowContactModal,
    setContactModalMode,
    handleSendReminder,
    handleResendConfirmation,
  } = item

  const btnClass =
    'inline-flex min-h-0 shrink-0 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-all cursor-pointer disabled:opacity-50'
  const canEditContact = request.patient_phone !== 'Dados ocultados pelo paciente'

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Link
        href={patientWorkspaceUrlFromBooking(request)}
        className={[
          btnClass,
          isDone
            ? 'border border-outline-variant/60 bg-surface-container-high text-on-surface hover:bg-surface-container-highest'
            : 'gradient-primary text-on-primary hover:brightness-110 shadow-ambient',
        ].join(' ')}
      >
        {isDone ? (
          <>
            <FileText className="h-3.5 w-3.5 shrink-0" />
            Ver dados
          </>
        ) : (
          <>
            <Stethoscope className="h-3.5 w-3.5 shrink-0" />
            {sessionCtaLabel}
          </>
        )}
      </Link>
      {canEditContact && (
        <button
          type="button"
          onClick={() => {
            setContactModalMode('edit')
            setShowContactModal(true)
          }}
          disabled={isPending}
          className={`${btnClass} border border-outline-variant/40 text-on-surface hover:bg-surface-container-high`}
        >
          <Pencil className="h-3.5 w-3.5 shrink-0" />
          {!compact && 'Editar contato'}
        </button>
      )}
      {canRegisterConsultationBilling(status) && (
        <button
          type="button"
          title="Pagamento"
          onClick={() => setShowPaymentModal(true)}
          className={`${btnClass} border border-outline-variant/60 bg-surface-container-highest text-on-surface hover:bg-primary/10 hover:border-primary/40`}
        >
          <Wallet className="h-3.5 w-3.5 shrink-0" />
          {!compact && <span>Pagamento</span>}
        </button>
      )}
      {showReschedule && (
        <button
          type="button"
          onClick={() => setShowModal(true)}
          disabled={isPending}
          className={`${btnClass} bg-tertiary-container/40 text-tertiary hover:bg-tertiary-container/60`}
        >
          <CalendarPlus className="h-3.5 w-3.5 shrink-0" />
          {!compact && 'Reagendar'}
        </button>
      )}
      {canRemind && (
        <button
          type="button"
          onClick={handleSendReminder}
          disabled={reminderPending || isPending}
          className={`${btnClass} border border-outline-variant/40 text-on-surface hover:bg-surface-container-high`}
        >
          {reminderPending ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
          ) : (
            <BellRing className="h-3.5 w-3.5 shrink-0" />
          )}
          {!compact && (reminderPending ? 'Enviando…' : 'Lembrete')}
        </button>
      )}
      {canResendConfirmation && (
        <button
          type="button"
          onClick={handleResendConfirmation}
          disabled={confirmationPending || isPending}
          className={`${btnClass} border border-outline-variant/40 text-on-surface hover:bg-surface-container-high`}
        >
          {confirmationPending ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" />
          ) : (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          )}
          {!compact && (confirmationPending ? 'Enviando…' : 'Confirmação')}
        </button>
      )}
      {(reminderFeedback || confirmationFeedback) && (
        <p className="w-full basis-full text-[11px] leading-snug text-on-surface-variant">
          {reminderFeedback ?? confirmationFeedback}
        </p>
      )}
    </div>
  )
}

/** Linha compacta para mobile — info em cima, ações embaixo (sem truncar o nome). */
export function PeriodBookingDenseRow({ request }: { request: BookingRequest }) {
  const item = usePeriodBookingItem(request)
  const { displayRequest, meta, isPending, reminderFeedback, confirmationFeedback } = item
  const metaLine = buildCompactMetaLine(displayRequest)

  return (
    <li
      className={[
        'border-b border-outline-variant/25 bg-surface-container-lowest transition-opacity last:border-b-0',
        meta.cardTint.replace('border-l-[4px]', 'border-l-[3px]'),
        isPending ? 'opacity-60' : '',
      ].join(' ')}
    >
      <div className="flex flex-col gap-2 px-3 py-2.5">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <p className="min-w-0 max-w-full text-[13px] font-semibold leading-snug text-on-surface break-words">
              {displayRequest.patient_name}
            </p>
            <span
              className={[
                'inline-flex shrink-0 items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide',
                meta.className,
              ].join(' ')}
            >
              <span className={['h-1.5 w-1.5 rounded-full', meta.dot].join(' ')} />
              {meta.label}
            </span>
            {displayRequest.confirmation_whatsapp_failed && (
              <span
                className="shrink-0 text-[9px] font-bold uppercase text-error"
                title="Falha no WhatsApp"
              >
                WA
              </span>
            )}
          </div>
          {metaLine && (
            <p className="mt-1 break-words text-[11px] leading-snug text-on-surface-variant">
              {metaLine}
            </p>
          )}
          {(reminderFeedback || confirmationFeedback) && (
            <p className="mt-1 text-[10px] leading-snug text-on-surface-variant">
              {reminderFeedback ?? confirmationFeedback}
            </p>
          )}
        </div>
        <PeriodBookingIconActions request={displayRequest} item={item} />
      </div>
      <PeriodBookingModals request={displayRequest} item={item} />
    </li>
  )
}

export function PeriodBookingCard({ request }: { request: BookingRequest }) {
  const item = usePeriodBookingItem(request)
  const { displayRequest, meta, isPending, canCancel, setShowCancelConfirm, reminderFeedback, confirmationFeedback } =
    item
  const compactMeta = buildCompactMetaLine(displayRequest)

  return (
    <div
      className={[
        'flex flex-col gap-2 rounded-xl border border-outline-variant/35 p-2.5 transition-opacity touch-manipulation sm:gap-3 sm:rounded-3xl sm:p-4 sm:shadow-ambient md:gap-4 md:p-5',
        meta.cardTint.replace('border-l-[4px]', 'border-l-[3px] sm:border-l-[4px]'),
        isPending ? 'opacity-60' : '',
      ].join(' ')}
    >
      <div className="flex items-start gap-2 sm:gap-3">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary/40 to-secondary/40 text-xs font-bold text-on-surface sm:h-10 sm:w-10 sm:rounded-2xl sm:text-sm">
          {getInitials(displayRequest.patient_name)}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-1.5 sm:gap-2">
            <p className="min-w-0 break-words text-[13px] font-bold leading-tight tracking-tight text-on-surface sm:text-sm">
              {displayRequest.patient_name}
            </p>
            {canCancel && (
              <button
                type="button"
                onClick={() => setShowCancelConfirm(true)}
                disabled={isPending}
                className="shrink-0 rounded px-1 py-0.5 text-[11px] font-semibold text-error transition-colors hover:underline cursor-pointer disabled:opacity-50 sm:rounded-lg sm:px-2 sm:text-xs"
              >
                Cancelar
              </button>
            )}
            {isPending && !canCancel && (
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-on-surface-variant sm:h-4 sm:w-4" aria-hidden />
            )}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 sm:mt-1">
            <span
              className={[
                'inline-flex items-center gap-0.5 rounded-full px-1.5 py-px text-[9px] font-extrabold uppercase tracking-wider sm:gap-1 sm:px-2 sm:py-0.5 sm:text-[10px]',
                meta.className,
              ].join(' ')}
            >
              <span className={['h-1 w-1 rounded-full sm:h-1.5 sm:w-1.5', meta.dot].join(' ')} />
              {meta.label}
            </span>
            <BookingConfirmationWhatsAppAlert
              failed={displayRequest.confirmation_whatsapp_failed}
              compact
            />
          </div>
          {compactMeta && (
            <p className="mt-1 break-words text-[11px] leading-tight text-on-surface-variant sm:hidden">
              {compactMeta}
            </p>
          )}
        </div>
      </div>

      <div className="hidden flex-col gap-1.5 sm:flex">
        <div className="flex items-center gap-2 text-xs text-on-surface-variant">
          <Phone className="h-3.5 w-3.5 shrink-0 text-outline" />
          <span>{formatRequestPhone(displayRequest.patient_phone, displayRequest.contact_phone_available)}</span>
        </div>
        {displayRequest.preferred_date && (
          <div className="flex items-center gap-2 text-xs text-on-surface-variant">
            <CalendarIcon className="h-3.5 w-3.5 shrink-0 text-outline" />
            <span>{formatBookingDate(displayRequest.preferred_date)}</span>
            {displayRequest.preferred_time && (
              <span className="tabular-nums">{displayRequest.preferred_time.slice(0, 5)}</span>
            )}
          </div>
        )}
        {displayRequest.service_name && (
          <p className="break-words text-xs text-on-surface-variant">{displayRequest.service_name}</p>
        )}
        {displayRequest.professional_name && (
          <div className="flex items-start gap-2 text-xs text-on-surface-variant">
            <User className="mt-0.5 h-3.5 w-3.5 shrink-0 text-outline" />
            <span className="min-w-0 break-words">{displayRequest.professional_name}</span>
          </div>
        )}
      </div>

      {(reminderFeedback || confirmationFeedback) && (
        <p className="break-words text-[10px] text-on-surface-variant sm:text-[11px]">
          {reminderFeedback ?? confirmationFeedback}
        </p>
      )}

      <div className="border-t border-outline-variant/25 pt-1.5 sm:border-outline-variant/30 sm:pt-2">
        <PeriodBookingActions request={displayRequest} item={item} />
      </div>
      <PeriodBookingModals request={displayRequest} item={item} />
    </div>
  )
}

export function PeriodBookingListRow({ request }: { request: BookingRequest }) {
  const item = usePeriodBookingItem(request)
  const { displayRequest, meta, isPending, canCancel, setShowCancelConfirm } = item
  const metaLine = buildMetaLine(displayRequest)

  return (
    <li
      className={[
        'rounded-xl border border-outline-variant/35 bg-surface-container-lowest transition-colors hover:border-primary/25 hover:bg-primary/[0.02] dark:bg-surface-container-low/30',
        meta.cardTint,
        isPending ? 'opacity-60' : '',
      ].join(' ')}
    >
      <div className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:gap-4 sm:p-4">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-primary/40 to-secondary/40 text-sm font-bold text-on-surface">
            {getInitials(displayRequest.patient_name)}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="min-w-0 break-words text-sm font-bold tracking-tight text-on-surface">
                {displayRequest.patient_name}
              </p>
              <span
                className={[
                  'inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider',
                  meta.className,
                ].join(' ')}
              >
                <span className={['h-1.5 w-1.5 rounded-full', meta.dot].join(' ')} />
                {meta.label}
              </span>
              {isPending && (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-on-surface-variant" aria-hidden />
              )}
            </div>
            <p className="mt-1 break-words text-xs text-on-surface-variant">{metaLine}</p>
          </div>
        </div>

        <div className="border-t border-outline-variant/20 pt-2 sm:shrink-0 sm:border-t-0 sm:pt-0">
          <div className="flex flex-wrap items-center gap-1.5">
            {canCancel && (
              <button
                type="button"
                onClick={() => setShowCancelConfirm(true)}
                disabled={isPending}
                className="inline-flex items-center justify-center rounded-xl px-2 py-1.5 text-xs font-semibold text-error transition-colors hover:underline hover:underline-offset-2 cursor-pointer disabled:opacity-50"
              >
                Cancelar
              </button>
            )}
            <PeriodBookingActions request={displayRequest} item={item} compact />
          </div>
        </div>
      </div>
      <PeriodBookingModals request={displayRequest} item={item} />
    </li>
  )
}
