'use client'

import {
  AlertCircle,
  Ban,
  BellRing,
  CalendarClock,
  CheckCircle2,
  FolderOpen,
  Play,
  PlusCircle,
  Receipt,
  Undo2,
  UserCheck,
  UserX,
  Wallet,
} from 'lucide-react'
import type { BookingRequest } from '@/lib/actions/booking-request'
import { shouldOfferBookingConfirmationResend } from '@/lib/notifications/booking-confirmation-ui'
import { BookingConfirmationWhatsAppAlert } from '@/components/dashboard/BookingConfirmationWhatsAppAlert'
import { canRegisterConsultationBilling } from '@/lib/consultation-billing'
import { useLinkedDelegationNav } from '@/app/(dashboard)/LinkedDelegationNavContext'
import { BookingActionTile } from './booking-action-tile'
import {
  bookingSessionCtaLabel,
  canCancelCheckIn,
  canRescheduleBooking,
  canShowCheckIn,
} from './booking-popup-utils'

export type BookingActionHandlers = {
  onClose: () => void
  onOpenSession: (request: BookingRequest) => void
  onOpenPaymentBilling: (request: BookingRequest) => void
  onPendingMain: (request: BookingRequest) => void
  onReschedule: (request: BookingRequest) => void
  onNewConsultation?: (request: BookingRequest) => void
  onViewData?: (request: BookingRequest) => void
  onOpenPatientHistory?: (request: BookingRequest) => void
  onOpenReceipt?: (request: BookingRequest) => void
  onEditContact?: (request: BookingRequest) => void
  onStatusChange: (request: BookingRequest, status: BookingRequest['status']) => void
  onSendReminder: (request: BookingRequest) => void
  onResendConfirmation?: (request: BookingRequest) => void
  onCheckIn?: (request: BookingRequest) => void
  onCancelCheckIn?: (request: BookingRequest) => void
  checkInPending?: boolean
  reminderPending?: boolean
  confirmationPending?: boolean
  confirmProceed: (
    message: string,
    onConfirm: () => void,
    confirmLabel?: string,
    danger?: boolean,
  ) => void
}

export function BookingActionItems({
  request,
  hideSession = false,
  hidePending = false,
  onClose,
  onOpenSession,
  onOpenPaymentBilling,
  onPendingMain,
  onReschedule,
  onNewConsultation,
  onOpenPatientHistory,
  onOpenReceipt,
  onStatusChange,
  onSendReminder,
  onResendConfirmation,
  onCheckIn,
  onCancelCheckIn,
  checkInPending = false,
  reminderPending = false,
  confirmationPending = false,
  confirmProceed,
}: BookingActionHandlers & {
  request: BookingRequest
  hideSession?: boolean
  hidePending?: boolean
}) {
  const { isTempProfessional } = useLinkedDelegationNav()
  const showSession =
    !hideSession &&
    !isTempProfessional &&
    request.status !== 'pending' &&
    request.status !== 'contacted'
  const showPayment = canRegisterConsultationBilling(request.status)
  const showPending =
    !hidePending && (request.status === 'pending' || request.status === 'contacted')
  const showReschedule = canRescheduleBooking(request.status)
  const showNewConsultation = Boolean(onNewConsultation)
  const showPatientHistory = Boolean(onOpenPatientHistory)
  const showReceipt = Boolean(onOpenReceipt) && Boolean(request.professional_id)
  const showScheduledActions = request.status === 'scheduled'
  const showRevertLate = request.status === 'late'
  const showCancel = request.status !== 'cancelled' && request.status !== 'done'
  const showCheckIn = canShowCheckIn(request) && Boolean(onCheckIn)
  const showCancelCheckIn = canCancelCheckIn(request) && Boolean(onCancelCheckIn)
  const showConfirmationResend =
    shouldOfferBookingConfirmationResend(request) && Boolean(onResendConfirmation)

  return (
    <div className="flex flex-col gap-2 lg:gap-2.5">
      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
        <span className="lg:hidden">Ações</span>
        <span className="hidden lg:inline">Ações Disponíveis</span>
      </h3>
      {showConfirmationResend ? (
        <BookingConfirmationWhatsAppAlert failed className="px-0.5" compact />
      ) : null}
      <div className="grid grid-cols-2 gap-2 lg:gap-2.5">
        {showSession ? (
          <BookingActionTile
            icon={Play}
            label={bookingSessionCtaLabel(request)}
            tone="accent"
            onClick={() => {
              onOpenSession(request)
              onClose()
            }}
          />
        ) : null}

        {showCheckIn ? (
          <BookingActionTile
            icon={UserCheck}
            label={checkInPending ? 'Registrando…' : 'Check-in'}
            tone="success"
            pending={checkInPending}
            onClick={() => onCheckIn!(request)}
          />
        ) : null}

        {showCancelCheckIn ? (
          <BookingActionTile
            icon={Undo2}
            label={checkInPending ? 'Cancelando…' : 'Cancelar check-in'}
            tone="muted"
            pending={checkInPending}
            onClick={() => {
              confirmProceed(
                'Cancelar o check-in desta consulta?',
                () => onCancelCheckIn!(request),
                'Sim, cancelar check-in',
                true,
              )
            }}
          />
        ) : null}

        {showPayment ? (
          <BookingActionTile
            icon={Wallet}
            label="Registrar pagamento"
            tone="payment"
            onClick={() => {
              onOpenPaymentBilling(request)
              onClose()
            }}
          />
        ) : null}

        {showReceipt ? (
          <BookingActionTile
            icon={Receipt}
            label="Gerar recibo"
            tone="payment"
            onClick={() => {
              onOpenReceipt!(request)
              onClose()
            }}
          />
        ) : null}

        {showPatientHistory ? (
          <BookingActionTile
            icon={FolderOpen}
            label="Histórico do paciente"
            tone="schedule"
            onClick={() => {
              onOpenPatientHistory!(request)
              onClose()
            }}
          />
        ) : null}

        {showPending ? (
          <BookingActionTile
            icon={AlertCircle}
            label="Confirmar horário"
            tone="accent"
            onClick={() => {
              onPendingMain(request)
              onClose()
            }}
          />
        ) : null}

        {showReschedule ? (
          <BookingActionTile
            icon={CalendarClock}
            label="Reagendar"
            tone="schedule"
            onClick={() => {
              onReschedule(request)
              onClose()
            }}
          />
        ) : null}

        {showNewConsultation ? (
          <BookingActionTile
            icon={PlusCircle}
            label="Nova consulta"
            tone="create"
            onClick={() => {
              onNewConsultation!(request)
              onClose()
            }}
          />
        ) : null}

        {showScheduledActions ? (
          <>
            <BookingActionTile
              icon={CheckCircle2}
              label="Marcar concluído"
              tone="success"
              onClick={() => onStatusChange(request, 'done')}
            />
            <BookingActionTile
              icon={UserX}
              label="Marcar falta"
              tone="warning"
              onClick={() => {
                confirmProceed(
                  'Marcar esta consulta como não compareceu?',
                  () => onStatusChange(request, 'late'),
                  'Sim, marcar falta',
                  true,
                )
              }}
            />
          </>
        ) : null}

        {showRevertLate ? (
          <BookingActionTile
            icon={Undo2}
            label="Reverter falta"
            tone="schedule"
            onClick={() => {
              confirmProceed(
                'Remover o status de não compareceu e voltar a consulta para agendada?',
                () => onStatusChange(request, 'scheduled'),
                'Sim, reverter',
              )
            }}
          />
        ) : null}

        {showCancel ? (
          <BookingActionTile
            icon={Ban}
            label="Cancelar consulta"
            tone="danger"
            onClick={() => {
              confirmProceed(
                'Deseja cancelar esta consulta?',
                () => onStatusChange(request, 'cancelled'),
                'Sim, cancelar',
                true,
              )
            }}
          />
        ) : null}

        <BookingActionTile
          icon={BellRing}
          label={reminderPending ? 'Enviando…' : 'Enviar lembrete'}
          tone="info"
          pending={reminderPending}
          onClick={() => onSendReminder(request)}
        />

        {showConfirmationResend ? (
          <BookingActionTile
            icon={CheckCircle2}
            label={confirmationPending ? 'Enviando…' : 'Reenviar confirmação'}
            tone="info"
            pending={confirmationPending}
            onClick={() => onResendConfirmation!(request)}
          />
        ) : null}
      </div>
    </div>
  )
}
