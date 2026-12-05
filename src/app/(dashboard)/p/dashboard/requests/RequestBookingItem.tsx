'use client'

import { useEffect, useState, useTransition } from 'react'
import {
  updateBookingRequestStatus,
  type BookingRequest,
} from '@/lib/actions/booking-request'
import { RescheduleBookingModal } from '@/components/RescheduleBookingModal'
import { BookingPatientContactModal } from '@/components/dashboard/BookingPatientContactModal'
import {
  Phone,
  Calendar,
  Clock,
  User,
  Loader2,
  CalendarPlus,
  CheckCheck,
  X,
  Pencil,
} from 'lucide-react'
import { ActionConfirmDialog } from '@/components/dashboard/ActionConfirmDialog'
import {
  REQUEST_STATUS_META,
  buildRequestMetaLine,
  formatRequestDate,
  formatRequestPhone,
  getRequestInitials,
  isOpenRequestStatus,
} from './request-booking-utils'

function useRequestBookingItem(request: BookingRequest) {
  const [displayRequest, setDisplayRequest] = useState(request)
  const [status, setStatus] = useState(request.status)
  const [isPending, startTransition] = useTransition()
  const [showModal, setShowModal] = useState(false)
  const [showContactModal, setShowContactModal] = useState(false)
  const [contactModalMode, setContactModalMode] = useState<'view' | 'edit'>('view')
  const [showCancelConfirm, setShowCancelConfirm] = useState(false)

  useEffect(() => {
    setDisplayRequest(request)
    setStatus(request.status)
  }, [request])

  const meta =
    status === 'pending' || status === 'contacted'
      ? REQUEST_STATUS_META[status]
      : REQUEST_STATUS_META.pending

  const canRespond = isOpenRequestStatus(status)

  const handleAction = (next: BookingRequest['status']) => {
    if (isPending) return
    setStatus(next)
    startTransition(async () => {
      const res = await updateBookingRequestStatus(request.id, next)
      if (res.error) setStatus(request.status)
    })
  }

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
    })
  }

  return {
    displayRequest,
    patchContact: (
      patch: Pick<BookingRequest, 'patient_name' | 'patient_phone' | 'patient_convenio' | 'notes'>,
    ) => {
      setDisplayRequest((prev) => ({ ...prev, ...patch }))
    },
    status,
    setStatus,
    isPending,
    showModal,
    setShowModal,
    showContactModal,
    setShowContactModal,
    contactModalMode,
    setContactModalMode,
    showCancelConfirm,
    setShowCancelConfirm,
    performCancel,
    meta,
    canRespond,
    handleAction,
  }
}

type ItemState = ReturnType<typeof useRequestBookingItem>

function RequestInfoRows({ request }: { request: BookingRequest }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-2 text-xs text-on-surface-variant">
        <Phone className="w-3.5 h-3.5 shrink-0 text-outline" />
        <span>{formatRequestPhone(request.patient_phone, request.contact_phone_available)}</span>
      </div>
      {request.preferred_date && (
        <div className="flex items-center gap-2 text-xs text-on-surface-variant">
          <Calendar className="w-3.5 h-3.5 shrink-0 text-outline" />
          <span>{formatRequestDate(request.preferred_date)}</span>
          {request.preferred_time && (
            <>
              <Clock className="w-3.5 h-3.5 shrink-0 text-outline" />
              <span>{request.preferred_time.slice(0, 5)}</span>
            </>
          )}
        </div>
      )}
      {request.service_name && (
        <div className="flex items-center gap-2 text-xs text-on-surface-variant">
          <span className="truncate">{request.service_name}</span>
        </div>
      )}
      {request.professional_name && (
        <div className="flex items-center gap-2 text-xs text-on-surface-variant">
          <User className="w-3.5 h-3.5 shrink-0 text-outline" />
          <span className="truncate">{request.professional_name}</span>
        </div>
      )}
    </div>
  )
}

function RequestContactButton({
  item,
  compact = false,
}: {
  item: ItemState
  compact?: boolean
}) {
  const { setShowContactModal, setContactModalMode } = item
  if (item.displayRequest.patient_phone === 'Dados ocultados pelo paciente') return null

  return (
    <button
      type="button"
      onClick={() => {
        setContactModalMode('edit')
        setShowContactModal(true)
      }}
      className={
        compact
          ? 'inline-flex min-h-10 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-outline-variant/40 px-3 py-2 text-xs font-semibold text-on-surface transition-colors hover:bg-surface-container-high sm:min-h-0'
          : 'inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-outline-variant/40 px-3 py-2 text-xs font-semibold text-on-surface transition-colors hover:bg-surface-container-high'
      }
    >
      <Pencil className="h-3.5 w-3.5 shrink-0" />
      Editar contato
    </button>
  )
}

function RequestActions({
  item,
  compact = false,
}: {
  item: ItemState
  compact?: boolean
}) {
  const { isPending, canRespond, setShowModal, handleAction, setShowCancelConfirm } = item
  if (!canRespond) return null

  const btnClass = compact
    ? 'inline-flex min-h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-all cursor-pointer disabled:opacity-50 sm:min-h-0'
    : 'flex flex-1 items-center justify-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl transition-colors cursor-pointer disabled:opacity-50'

  const wrapperClass = compact
    ? 'flex flex-wrap items-center gap-2'
    : 'flex flex-col gap-2 pt-1 border-t border-outline-variant/30'

  return (
    <div className={wrapperClass}>
      <RequestContactButton item={item} compact={compact} />
      <div className={compact ? 'flex flex-wrap items-center gap-2' : 'flex items-center gap-2'}>
      <button
        type="button"
        onClick={() => setShowModal(true)}
        disabled={isPending}
        className={`${btnClass} bg-tertiary-container/40 text-tertiary hover:bg-tertiary-container/60`}
      >
        <CalendarPlus className="w-3.5 h-3.5" />
        Reagendar
      </button>
      <button
        type="button"
        onClick={() => handleAction('scheduled')}
        disabled={isPending}
        className={`${btnClass} gradient-primary text-on-primary hover:brightness-110 shadow-ambient`}
      >
        <CheckCheck className="w-3.5 h-3.5" />
        Aceitar
      </button>
      <button
        type="button"
        onClick={() => setShowCancelConfirm(true)}
        disabled={isPending}
        className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-xl p-2 text-outline transition-colors hover:bg-error-container/30 hover:text-error cursor-pointer disabled:opacity-50 sm:min-h-0"
        title="Recusar solicitação"
      >
        <X className="w-4 h-4" />
      </button>
      </div>
    </div>
  )
}

function RequestModals({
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
    showModal,
    setShowModal,
    showContactModal,
    setShowContactModal,
    contactModalMode,
    showCancelConfirm,
    setShowCancelConfirm,
    performCancel,
    isPending,
  } = item

  return (
    <>
      <ActionConfirmDialog
        open={showCancelConfirm}
        title="Recusar solicitação"
        description="Deseja realmente recusar esta solicitação de agendamento?"
        confirmLabel="Sim, recusar"
        isPending={isPending}
        titleId={`cancel-request-title-${request.id}`}
        onConfirm={performCancel}
        onCancel={() => setShowCancelConfirm(false)}
      />

      {showModal ? (
        <RescheduleBookingModal
          request={{ ...displayRequest, status }}
          mode="reschedule"
          onClose={() => setShowModal(false)}
          onAccepted={() => setStatus('scheduled')}
          onRescheduled={() => setStatus('scheduled')}
        />
      ) : null}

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

function RequestStatusBadge({ item }: { item: ItemState }) {
  const { meta, isPending } = item
  return (
    <span
      className={[
        'inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full shrink-0',
        meta.className,
      ].join(' ')}
    >
      <span className={['w-1.5 h-1.5 rounded-full', meta.dot].join(' ')} />
      {meta.label}
      {isPending && (
        <Loader2 className="w-3 h-3 animate-spin ml-0.5" aria-hidden />
      )}
    </span>
  )
}

export function RequestBookingCard({ request }: { request: BookingRequest }) {
  const item = useRequestBookingItem(request)
  const { meta, isPending } = item

  if (item.status === 'cancelled') return null

  return (
    <div
      className={[
        'rounded-3xl shadow-ambient p-4 sm:p-5 flex flex-col gap-3 sm:gap-4 transition-opacity border border-outline-variant/35',
        meta.cardTint,
        isPending ? 'opacity-60' : '',
      ].join(' ')}
    >
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-primary/40 to-secondary/40 shrink-0 flex items-center justify-center text-on-surface font-bold text-sm">
          {getRequestInitials(item.displayRequest.patient_name)}
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-bold text-on-surface text-sm truncate tracking-tight">
            {item.displayRequest.patient_name}
          </p>
          <div className="mt-1">
            <RequestStatusBadge item={item} />
          </div>
        </div>
      </div>

      <RequestInfoRows request={item.displayRequest} />
      <RequestActions item={item} />
      <RequestModals request={request} item={item} />
    </div>
  )
}

export function RequestBookingListRow({ request }: { request: BookingRequest }) {
  const item = useRequestBookingItem(request)
  const { meta, isPending } = item
  const metaLine = buildRequestMetaLine(item.displayRequest)

  if (item.status === 'cancelled') return null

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
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-primary/40 to-secondary/40 shrink-0 flex items-center justify-center text-on-surface font-bold text-sm">
            {getRequestInitials(item.displayRequest.patient_name)}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-bold text-on-surface text-sm truncate tracking-tight">
                {request.patient_name}
              </p>
              <RequestStatusBadge item={item} />
            </div>
            <p className="mt-1 text-xs text-on-surface-variant line-clamp-2">{metaLine}</p>
          </div>
        </div>

        <div className="border-t border-outline-variant/20 pt-3 sm:shrink-0 sm:border-t-0 sm:pt-0">
          <RequestActions item={item} compact />
        </div>
      </div>
      <RequestModals request={request} item={item} />
    </li>
  )
}
