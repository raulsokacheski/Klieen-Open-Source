'use client'

import { useCallback, useEffect, useMemo, useState, useTransition } from 'react'
import {
  X,
  CheckCheck,
  Phone,
  CalendarPlus,
  Loader2,
  AlertCircle,
  BellRing,
} from 'lucide-react'
import type { BookingRequest } from '@/lib/actions/booking-request'
import {
  getRescheduleContext,
  rescheduleBookingRequest,
  updateBookingRequestStatus,
  type RescheduleContext,
} from '@/lib/actions/booking-request'
import { sendBookingReminderAction } from '@/lib/actions/booking-reminder'
import { useAsyncAction } from '@/hooks/useAsyncAction'
import { ReschedulePicker } from '@/components/ReschedulePicker'

function p2(n: number) {
  return String(n).padStart(2, '0')
}

function formatPhone(p: string) {
  let d = p.replace(/\D/g, '')
  if (d.startsWith('55') && (d.length === 12 || d.length === 13)) d = d.slice(2)
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return p
}

function formatDate(iso: string) {
  const [y, m, d] = iso.split('-')
  return `${d}/${m}/${y}`
}

function todayIso() {
  const d = new Date()
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`
}

function isPendingStatus(status: BookingRequest['status']) {
  return status === 'pending' || status === 'contacted'
}

export type RescheduleBookingModalMode = 'accept' | 'reschedule' | 'reschedule-only'

interface Props {
  request: BookingRequest
  mode: RescheduleBookingModalMode
  onClose: () => void
  onAccepted?: (id: string) => void
  onRescheduled?: (id: string, date: string, time: string) => void
}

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

export function RescheduleBookingModal({
  request,
  mode,
  onClose,
  onAccepted,
  onRescheduled,
}: Props) {
  useBodyScrollLock(true)

  const [isPending, startTransition] = useTransition()
  const { isPending: reminderPending, run: runReminderAction } = useAsyncAction()
  const [error, setError] = useState<string | null>(null)
  const [reminderFeedback, setReminderFeedback] = useState<string | null>(null)
  const [context, setContext] = useState<RescheduleContext | null>(null)
  const [loadingContext, setLoadingContext] = useState(mode !== 'accept')

  const [selectedLocationId, setSelectedLocationId] = useState<string>('')
  const [selectedServiceId, setSelectedServiceId] = useState<string>('')
  const [newDate, setNewDate] = useState(request.preferred_date ?? todayIso())
  const [newTime, setNewTime] = useState(request.preferred_time?.slice(0, 5) ?? '')
  const [manualTimeUsed, setManualTimeUsed] = useState(false)

  const [activeMode, setActiveMode] = useState(mode)

  useEffect(() => {
    setActiveMode(mode)
  }, [mode])

  const showRescheduleForm =
    activeMode === 'reschedule' || activeMode === 'reschedule-only'
  const pending = isPendingStatus(request.status)
  const showModeTabs = pending && mode === 'accept'

  useEffect(() => {
    if (!showRescheduleForm) return
    let cancelled = false
    setLoadingContext(true)
    getRescheduleContext(request.id)
      .then((ctx) => {
        if (cancelled) return
        setContext(ctx)
        if (!ctx) {
          setLoadingContext(false)
          return
        }
        const initialLocation =
          ctx.current.location_id && ctx.locations.some((l) => l.id === ctx.current.location_id)
            ? ctx.current.location_id
            : ctx.locations[0]?.id ?? ''
        setSelectedLocationId(initialLocation)

        const services = initialLocation ? ctx.servicesByLocationId[initialLocation] ?? [] : []
        const initialService =
          ctx.current.service_id && services.some((s) => s.id === ctx.current.service_id)
            ? ctx.current.service_id
            : services[0]?.id ?? ''
        setSelectedServiceId(initialService)
        setLoadingContext(false)
      })
      .catch(() => {
        if (!cancelled) setLoadingContext(false)
      })
    return () => {
      cancelled = true
    }
  }, [request.id, showRescheduleForm])

  const effectiveServices = useMemo(() => {
    if (!context || !selectedLocationId) return []
    return context.servicesByLocationId[selectedLocationId] ?? []
  }, [context, selectedLocationId])

  const selectedService = useMemo(
    () => effectiveServices.find((service) => service.id === selectedServiceId) ?? null,
    [effectiveServices, selectedServiceId],
  )

  useEffect(() => {
    if (!showRescheduleForm || effectiveServices.length === 0) return
    if (selectedServiceId && effectiveServices.some((s) => s.id === selectedServiceId)) return
    setSelectedServiceId(effectiveServices[0]?.id ?? '')
    setNewTime('')
    setManualTimeUsed(false)
  }, [effectiveServices, selectedServiceId, showRescheduleForm])

  const handleLocationChange = (locationId: string) => {
    setSelectedLocationId(locationId)
    setNewTime('')
    setManualTimeUsed(false)
    if (!context) return
    const services = context.servicesByLocationId[locationId] ?? []
    const nextService =
      request.service_id && services.some((s) => s.id === request.service_id)
        ? request.service_id
        : services[0]?.id ?? ''
    setSelectedServiceId(nextService)
  }

  const handleDateTimeChange = useCallback((date: string, time: string) => {
    setNewDate(date)
    setNewTime(time)
    if (!time) setManualTimeUsed(false)
  }, [])

  const initials = request.patient_name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((n) => n[0])
    .join('')
    .toUpperCase()

  const headerTitle = useMemo(() => {
    if (activeMode === 'accept') return 'Nova solicitação'
    if (pending) return 'Alterar horário'
    return 'Reagendar consulta'
  }, [activeMode, pending])

  const currentBookingMeta = useMemo(() => {
    const parts: string[] = []
    if (request.preferred_date) {
      let slot = formatDate(request.preferred_date)
      if (request.preferred_time) slot += ` · ${request.preferred_time.slice(0, 5)}`
      parts.push(slot)
    }
    if (request.location_name) parts.push(request.location_name)
    if (request.service_name) parts.push(request.service_name)
    if (request.professional_name) parts.push(request.professional_name)
    return parts.join(' · ')
  }, [request])

  function handleAccept() {
    setError(null)
    setReminderFeedback(null)
    startTransition(async () => {
      const res = await updateBookingRequestStatus(request.id, 'scheduled')
      if (res.error) {
        setError(res.error)
        return
      }
      onAccepted?.(request.id)
      onClose()
    })
  }

  function handleReschedule() {
    if (!newDate || !newTime) return
    if (showRescheduleForm && effectiveServices.length > 0 && !selectedServiceId) {
      setError('Selecione um serviço.')
      return
    }
    setError(null)
    setReminderFeedback(null)
    startTransition(async () => {
      const res = await rescheduleBookingRequest(request.id, newDate, newTime, {
        locationId: selectedLocationId || null,
        serviceId: selectedServiceId || null,
        confirmOverrideBlocked: manualTimeUsed || undefined,
      })
      if (res.error) {
        setError(res.error)
        return
      }
      onRescheduled?.(request.id, newDate, newTime)
      onClose()
    })
  }

  function handleSendReminder() {
    void runReminderAction(async () => {
      setError(null)
      setReminderFeedback(null)
      const res = await sendBookingReminderAction(request.id)
      if (res.error) {
        setError(res.error)
        return
      }
      setReminderFeedback('Lembrete enviado com sucesso.')
    })
  }

  const showLocationPicker = (context?.locations.length ?? 0) > 1
  const canSubmitReschedule =
    !isPending &&
    !!newDate &&
    !!newTime &&
    (!showRescheduleForm || effectiveServices.length === 0 || !!selectedServiceId)

  const modalShellClass = showRescheduleForm
    ? 'flex h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-t-[2rem] border border-outline-variant/30 bg-surface-container-lowest shadow-2xl sm:h-auto sm:max-h-[90vh] sm:rounded-[2rem]'
    : 'flex w-full max-w-lg flex-col overflow-hidden rounded-t-3xl bg-surface-container-lowest shadow-2xl sm:max-h-[92dvh] sm:rounded-3xl'

  return (
    <div
      className={`fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center ${
        showRescheduleForm ? 'bg-black/45 sm:p-6' : 'bg-inverse-surface/50 backdrop-blur-sm sm:p-4'
      }`}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        className={modalShellClass}
        role="dialog"
        aria-modal="true"
        aria-labelledby="reschedule-modal-title"
      >
        {/* Header */}
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-outline-variant/20 px-4 py-3 sm:px-5 sm:py-3.5">
          <div className="min-w-0">
            {pending && activeMode === 'accept' ? (
              <span className="mb-1 inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-tertiary">
                <span className="h-2 w-2 rounded-full bg-tertiary-fixed-dim" />
                Pendente
              </span>
            ) : null}
            <h2
              id="reschedule-modal-title"
              className={`font-bold text-on-surface ${showRescheduleForm ? 'text-lg font-black' : 'text-base'}`}
            >
              {headerTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-on-surface-variant transition-colors hover:bg-surface-container-high cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div
          className={
            showRescheduleForm
              ? 'flex min-h-0 flex-1 flex-col overflow-y-auto lg:flex-row lg:overflow-hidden'
              : 'min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 py-5'
          }
        >
          <div
            className={
              showRescheduleForm
                ? 'space-y-3 border-b border-outline-variant/20 p-4 sm:p-5 lg:min-h-0 lg:flex-[0.85] lg:overflow-y-auto lg:border-b-0 lg:border-r'
                : 'contents'
            }
          >
          {/* Patient summary */}
          <div className="flex items-start gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl gradient-primary text-sm font-bold text-on-primary shadow-ambient">
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold leading-tight text-on-surface">
                {request.patient_name}
              </p>
              <p className="mt-0.5 flex items-center gap-1 text-xs text-on-surface-variant">
                <Phone className="h-3 w-3 shrink-0" />
                {formatPhone(request.patient_phone)}
              </p>
              {currentBookingMeta ? (
                <p className="mt-1 line-clamp-2 text-xs leading-snug text-on-surface-variant">
                  {currentBookingMeta}
                </p>
              ) : null}
            </div>
          </div>

          {showModeTabs ? (
            <div className="flex rounded-xl bg-surface-container-high p-0.5 gap-0.5">
              <button
                type="button"
                onClick={() => setActiveMode('accept')}
                className={`flex-1 py-2.5 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                  activeMode === 'accept'
                    ? 'bg-surface-container-lowest text-on-surface shadow-sm'
                    : 'text-outline hover:text-on-surface-variant'
                }`}
              >
                Confirmar horário
              </button>
              <button
                type="button"
                onClick={() => setActiveMode('reschedule')}
                className={`flex-1 py-2.5 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                  activeMode === 'reschedule'
                    ? 'bg-surface-container-lowest text-on-surface shadow-sm'
                    : 'text-outline hover:text-on-surface-variant'
                }`}
              >
                Alterar horário
              </button>
            </div>
          ) : null}

          {/* Accept mode */}
          {activeMode === 'accept' ? (
            <p className="text-sm text-on-surface-variant leading-relaxed">
              Confirme o agendamento exatamente como o paciente solicitou, sem alterar data, horário ou
              unidade.
            </p>
          ) : null}

          {/* Reschedule form — left column: context */}
          {showRescheduleForm ? (
            loadingContext ? (
              <div className="flex items-center justify-center py-10 lg:col-span-2">
                <Loader2 className="w-5 h-5 animate-spin text-on-surface-variant" />
              </div>
            ) : (
              <>
                {showLocationPicker ? (
                  <div>
                    <label
                      htmlFor="reschedule-location"
                      className="mb-2 block text-xs font-semibold uppercase tracking-wide text-on-surface-variant"
                    >
                      Unidade
                    </label>
                    <select
                      id="reschedule-location"
                      value={selectedLocationId}
                      onChange={(e) => handleLocationChange(e.target.value)}
                      className="w-full cursor-pointer rounded-xl border border-outline-variant/50 bg-surface-container-low px-3 py-3 text-sm text-on-surface"
                    >
                      {(context?.locations ?? []).map((location) => (
                        <option key={location.id} value={location.id}>
                          {location.name}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : null}

                {effectiveServices.length > 0 ? (
                  <div>
                    <label
                      htmlFor="reschedule-service"
                      className="mb-2 block text-xs font-semibold uppercase tracking-wide text-on-surface-variant"
                    >
                      Serviço
                    </label>
                    <select
                      id="reschedule-service"
                      value={selectedServiceId}
                      onChange={(e) => {
                        setSelectedServiceId(e.target.value)
                        setNewTime('')
                        setManualTimeUsed(false)
                      }}
                      className="w-full cursor-pointer rounded-xl border border-outline-variant/50 bg-surface-container-low px-3 py-3 text-sm text-on-surface"
                    >
                      {effectiveServices.map((service) => (
                        <option key={service.id} value={service.id}>
                          {service.name} ({service.duration_min} min)
                        </option>
                      ))}
                    </select>
                  </div>
                ) : selectedLocationId ? (
                  <p className="rounded-xl border border-outline-variant/40 px-3 py-2.5 text-sm text-on-surface-variant">
                    Nenhum serviço disponível nesta unidade para este profissional.
                  </p>
                ) : null}
              </>
            )
          ) : null}

          {!showRescheduleForm && error ? (
            <div className="flex items-start gap-2 rounded-xl border border-error-container bg-error-container/30 px-3 py-2.5 text-sm text-error">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              {error}
            </div>
          ) : null}

          {!showRescheduleForm && reminderFeedback ? (
            <div className="flex items-center gap-2 rounded-xl border border-primary/20 bg-primary/10 px-3 py-2.5 text-sm text-primary">
              <BellRing className="h-4 w-4 shrink-0" />
              {reminderFeedback}
            </div>
          ) : null}
          </div>

          {showRescheduleForm ? (
            <div className="flex min-h-0 flex-col p-4 sm:p-5 lg:flex-[1.15] lg:overflow-y-auto">
              {loadingContext ? null : (
                <ReschedulePicker
                  key={`${selectedLocationId}-${selectedServiceId}`}
                  requestId={request.id}
                  initialDate={request.preferred_date}
                  locationId={selectedLocationId || null}
                  serviceDurationMin={selectedService?.duration_min}
                  onDateTimeChange={handleDateTimeChange}
                  onManualTimeUsed={() => setManualTimeUsed(true)}
                  onGridSlotSelect={() => setManualTimeUsed(false)}
                  spacious
                />
              )}

              {error ? (
                <div className="mt-4 flex items-start gap-2 rounded-xl border border-error-container bg-error-container/30 px-3 py-2.5 text-sm text-error">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                  {error}
                </div>
              ) : null}

              {reminderFeedback ? (
                <div className="mt-4 flex items-center gap-2 rounded-xl border border-primary/20 bg-primary/10 px-3 py-2.5 text-sm text-primary">
                  <BellRing className="h-4 w-4 shrink-0" />
                  {reminderFeedback}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* Footer actions */}
        <div className="shrink-0 space-y-2 border-t border-outline-variant/20 bg-surface-container-lowest px-5 pb-5 pt-3 sm:px-6">
          {activeMode === 'accept' ? (
            <button
              type="button"
              onClick={handleAccept}
              disabled={isPending}
              className="w-full flex items-center justify-center gap-2.5 bg-gradient-to-br from-primary to-primary-container disabled:opacity-60 text-on-primary font-bold py-3.5 rounded-2xl transition-all cursor-pointer shadow-lg shadow-primary/10 text-base hover:brightness-110 active:scale-[0.98]"
            >
              {isPending ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" /> Confirmando…
                </>
              ) : (
                <>
                  <CheckCheck className="w-5 h-5" /> Confirmar como solicitado
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleReschedule}
              disabled={!canSubmitReschedule}
              className="w-full flex items-center justify-center gap-2.5 bg-gradient-to-br from-primary to-primary-container disabled:opacity-60 text-on-primary font-bold py-3.5 rounded-2xl transition-all cursor-pointer shadow-lg shadow-primary/10 text-base hover:brightness-110 active:scale-[0.98]"
            >
              {isPending ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" /> Salvando…
                </>
              ) : (
                <>
                  <CalendarPlus className="w-5 h-5" /> Confirmar reagendamento
                </>
              )}
            </button>
          )}

          {pending ? (
            <button
              type="button"
              onClick={handleSendReminder}
              disabled={reminderPending || isPending}
              className="w-full flex items-center justify-center gap-2 text-sm font-semibold py-3 rounded-2xl border border-outline-variant/40 text-on-surface hover:bg-surface-container-high transition-colors cursor-pointer disabled:opacity-60"
            >
              {reminderPending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" /> Enviando…
                </>
              ) : (
                <>
                  <BellRing className="w-4 h-4" /> Enviar lembrete
                </>
              )}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  )
}

/** @deprecated Use RescheduleBookingModal with mode prop */
export function PendingRequestModal({
  request,
  onClose,
  onAccepted,
  onRescheduled,
  initialTab = 'main',
}: {
  request: BookingRequest
  onClose: () => void
  onAccepted: (id: string) => void
  onRescheduled: (id: string, date: string, time: string) => void
  initialTab?: 'main' | 'reschedule'
}) {
  const pending = isPendingStatus(request.status)
  const mode: RescheduleBookingModalMode =
    initialTab === 'reschedule'
      ? pending
        ? 'reschedule'
        : 'reschedule-only'
      : pending
        ? 'accept'
        : 'reschedule-only'

  return (
    <RescheduleBookingModal
      request={request}
      mode={mode}
      onClose={onClose}
      onAccepted={onAccepted}
      onRescheduled={onRescheduled}
    />
  )
}
