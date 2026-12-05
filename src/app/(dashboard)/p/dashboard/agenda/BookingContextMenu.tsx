'use client'

import { useEffect } from 'react'
import { CalendarDays, Clock3, Pencil, Play, X } from 'lucide-react'
import type { BookingRequest } from '@/lib/actions/booking-request'
import { BookingConfirmationWhatsAppAlert } from '@/components/dashboard/BookingConfirmationWhatsAppAlert'
import { useLinkedDelegationNav } from '@/app/(dashboard)/LinkedDelegationNavContext'
import { BookingActionItems, type BookingActionHandlers } from './booking-action-items'
import {
  BOOKING_STATUS_LABELS,
  bookingPhoneLabel,
  bookingSessionCtaLabel,
  bookingSourceShortLabel,
  canCancelCheckIn,
  formatBookingDateLabel,
  formatTimeFromIso,
} from './booking-popup-utils'

export type { BookingActionHandlers }

function useBodyScrollLock(locked: boolean) {
  useEffect(() => {
    if (!locked) return
    const scrollY = window.scrollY
    const { style } = document.body
    const prevOverflow = style.overflow
    const prevPosition = style.position
    const prevTop = style.top
    const prevWidth = style.width

    style.overflow = 'hidden'
    style.position = 'fixed'
    style.top = `-${scrollY}px`
    style.width = '100%'

    return () => {
      style.overflow = prevOverflow
      style.position = prevPosition
      style.top = prevTop
      style.width = prevWidth
      window.scrollTo(0, scrollY)
    }
  }, [locked])
}

function canStartScheduledSession(request: BookingRequest, isTempProfessional: boolean): boolean {
  if (isTempProfessional) return false
  return request.status !== 'pending' && request.status !== 'contacted' && request.status !== 'cancelled'
}

export function BookingDetailDialog({
  request,
  onClose,
  onEditContact,
  checkInPending,
  reminderPending,
  confirmationPending,
  ...handlers
}: BookingActionHandlers & {
  request: BookingRequest
}) {
  useBodyScrollLock(true)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const { isTempProfessional } = useLinkedDelegationNav()
  const timeLabel = request.preferred_time?.slice(0, 5)
  const dateLabel = request.preferred_date ? formatBookingDateLabel(request.preferred_date) : null
  const convenio = request.patient_convenio?.trim() || null
  const notes = request.notes?.trim() || null
  const location = request.location_name?.trim() || null
  const serviceLine = [request.service_name, request.professional_name].filter(Boolean).join(' · ')
  const showStart = canStartScheduledSession(request, isTempProfessional)
  const showPending = request.status === 'pending' || request.status === 'contacted'
  const sessionLabel = bookingSessionCtaLabel(request)
  const phone = bookingPhoneLabel(request)
  const sourceLabel = bookingSourceShortLabel(request.booking_source)
  const canEdit = Boolean(onEditContact) && request.patient_phone !== 'Dados ocultados pelo paciente'
  const checkInTime =
    canCancelCheckIn(request) && request.checked_in_at
      ? formatTimeFromIso(request.checked_in_at)
      : null

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-on-surface/40 p-0 backdrop-blur-sm lg:items-center lg:p-4"
      onPointerDown={onClose}
    >
      <div
        className="relative z-[101] flex w-full max-w-lg max-h-[min(92dvh,42rem)] flex-col overflow-hidden rounded-t-3xl bg-surface-container-lowest shadow-xl lg:max-w-4xl lg:rounded-3xl"
        onPointerDown={(ev) => ev.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="booking-detail-title"
      >
        <div className="flex shrink-0 justify-center pt-2 pb-1 lg:hidden">
          <div className="h-1 w-12 rounded-full bg-outline-variant" />
        </div>

        <div className="relative shrink-0 border-b border-outline-variant/40 px-4 pb-3 pt-1 lg:px-5 lg:py-4">
          <div className="flex items-start justify-between gap-3 pr-8">
            <div className="flex min-w-0 flex-col gap-1 lg:gap-1.5">
              <h2
                id="booking-detail-title"
                className="text-[20px] font-bold uppercase leading-6 tracking-wide text-on-surface lg:text-[22px] lg:leading-7"
              >
                {request.patient_name}
              </h2>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-on-surface-variant lg:gap-3">
                {dateLabel ? (
                  <span className="inline-flex items-center gap-1.5">
                    <CalendarDays className="hidden h-4 w-4 lg:inline" aria-hidden />
                    {dateLabel}
                  </span>
                ) : null}
                {dateLabel && timeLabel ? (
                  <span className="lg:hidden" aria-hidden>
                    ·
                  </span>
                ) : null}
                {timeLabel ? (
                  <span className="inline-flex items-center gap-1 tabular-nums">
                    <Clock3 className="h-3.5 w-3.5" aria-hidden />
                    {timeLabel}
                  </span>
                ) : null}
                <span className="rounded-full bg-surface-container-high px-2 py-0.5 text-[11px] font-medium uppercase tracking-wide text-on-surface-variant">
                  {BOOKING_STATUS_LABELS[request.status]}
                </span>
                {sourceLabel ? (
                  <span className="text-[11px] font-medium text-on-surface-variant">
                    ({sourceLabel})
                  </span>
                ) : null}
              </div>
              {serviceLine || location ? (
                <div className="hidden flex-col gap-0 text-sm leading-snug text-on-surface-variant lg:flex">
                  {serviceLine ? <p className="font-medium text-on-surface">{serviceLine}</p> : null}
                  {location ? <p>{location}</p> : null}
                </div>
              ) : null}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="absolute right-3 top-3 flex h-8 w-8 cursor-pointer items-center justify-center rounded-full text-outline transition-colors hover:bg-surface-container-high hover:text-on-surface lg:right-5 lg:top-4"
              aria-label="Fechar"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-surface">
          <div className="grid grid-cols-1 gap-4 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] lg:grid-cols-12 lg:gap-4 lg:p-4 lg:pb-4">
            <div className="flex flex-col gap-3 lg:col-span-5 lg:border-r lg:border-outline-variant/50 lg:pr-4">
              {serviceLine || location ? (
                <div className="flex flex-col gap-0.5 text-sm text-on-surface lg:hidden">
                  {serviceLine ? <p>{serviceLine}</p> : null}
                  {location ? <p className="text-on-surface-variant">{location}</p> : null}
                </div>
              ) : null}

              <div className="grid grid-cols-2 gap-3 border-t border-outline-variant/50 pt-3 lg:grid-cols-1 lg:gap-0 lg:rounded-xl lg:border lg:bg-surface-container-lowest lg:px-3 lg:py-2.5">
                <div className="flex flex-col gap-0.5 lg:flex-row lg:items-center lg:justify-between lg:border-b lg:border-outline-variant/50 lg:pb-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                    Telefone
                  </span>
                  <span className="text-sm font-medium tabular-nums text-on-surface">{phone}</span>
                </div>
                {convenio ? (
                  <div className="flex flex-col gap-0.5 text-right lg:mt-2 lg:flex-row lg:items-center lg:justify-between lg:text-left">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                      Convênio
                    </span>
                    <span className="text-sm font-medium text-on-surface">{convenio}</span>
                  </div>
                ) : null}
                {checkInTime ? (
                  <div className="col-span-2 flex flex-col gap-0.5 lg:col-span-1 lg:mt-2 lg:flex-row lg:items-center lg:justify-between">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                      Check-in
                    </span>
                    <span className="text-sm font-medium tabular-nums text-on-surface">
                      às {checkInTime}
                    </span>
                  </div>
                ) : null}
              </div>

              {notes ? (
                <div className="flex flex-col gap-0.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-variant">
                    Observações
                  </span>
                  <p className="line-clamp-2 whitespace-pre-wrap text-sm text-on-surface-variant">{notes}</p>
                </div>
              ) : null}

              <BookingConfirmationWhatsAppAlert
                failed={request.confirmation_whatsapp_failed}
                compact
              />

              {showStart || showPending || canEdit ? (
                <div className="mt-1 flex flex-col gap-1.5 lg:mt-auto">
                  {showStart ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          handlers.onOpenSession(request)
                          onClose()
                        }}
                        className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary-container px-5 text-sm font-semibold text-on-primary-container transition-colors hover:bg-primary hover:text-on-primary"
                      >
                        <Play className="h-4 w-4 fill-current" aria-hidden />
                        {sessionLabel}
                      </button>
                      <p className="text-center text-[11px] font-medium leading-tight text-on-surface-variant">
                        Abre este horário da agenda — não cria outro atendimento.
                      </p>
                    </>
                  ) : null}

                  {showPending && !showStart ? (
                    <button
                      type="button"
                      onClick={() => {
                        handlers.onPendingMain(request)
                        onClose()
                      }}
                      className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary-container px-5 text-sm font-semibold text-on-primary-container transition-colors hover:bg-primary hover:text-on-primary"
                    >
                      Confirmar horário
                    </button>
                  ) : null}

                  {canEdit ? (
                    <button
                      type="button"
                      className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-surface-container-high px-5 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-dim"
                      onClick={() => {
                        onEditContact!(request)
                        onClose()
                      }}
                    >
                      <Pencil className="h-4 w-4" aria-hidden />
                      Editar contato
                    </button>
                  ) : null}
                </div>
              ) : null}
            </div>

            <div className="flex flex-col lg:col-span-7 lg:pl-2">
              <BookingActionItems
                {...handlers}
                onClose={onClose}
                onEditContact={onEditContact}
                request={request}
                hideSession
                hidePending={showPending}
                checkInPending={checkInPending}
                reminderPending={reminderPending}
                confirmationPending={confirmationPending}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
