'use client'

import { useEffect, useMemo, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  CalendarDays,
  Clock3,
  Loader2,
  Play,
  UserCheck,
  Undo2,
} from 'lucide-react'
import type { TodayBooking } from '@/lib/actions/booking-request'
import { cancelCheckIn, checkIn } from '@/lib/actions/booking-request'
import { ActionConfirmDialog } from '@/components/dashboard/ActionConfirmDialog'
import { getTodayDateSaoPaulo } from '@/lib/date/brazil-today'
import {
  BOOKING_WAITING_LABEL,
  BOOKING_WAITING_ROW,
  isBookingWaiting,
} from '@/lib/booking/booking-waiting-state'
import { formatTime } from '../home/home-format'
import { useLinkedDelegationNav } from '@/app/(dashboard)/LinkedDelegationNavContext'
import { attendanceSessionUrl } from '@/lib/patients/patient-workspace-url'

function formatBookingDateShort(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  const dt = new Date(y, m - 1, d)
  return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short' }).format(dt)
}

function canCheckInToday(booking: TodayBooking): boolean {
  const today = getTodayDateSaoPaulo()
  return (
    booking.preferred_date === today &&
    (booking.status === 'scheduled' || booking.status === 'late') &&
    !booking.checked_in_at &&
    !booking.session_started_at
  )
}

function formatCheckInTime(iso: string): string {
  const d = new Date(iso)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

export function CheckInPageClient({
  initialBookings,
}: {
  initialBookings: TodayBooking[]
}) {
  const router = useRouter()
  const { isTempProfessional } = useLinkedDelegationNav()
  const [bookings, setBookings] = useState(initialBookings)
  const [pendingId, setPendingId] = useState<string | null>(null)
  const [cancelCheckInTarget, setCancelCheckInTarget] = useState<TodayBooking | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [, startAction] = useTransition()

  useEffect(() => {
    setBookings(initialBookings)
  }, [initialBookings])

  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') router.refresh()
    }, 60_000)
    return () => window.clearInterval(id)
  }, [router])

  const waiting = useMemo(
    () =>
      bookings
        .filter(isBookingWaiting)
        .sort((a, b) => {
          const ta = a.checked_in_at ? new Date(a.checked_in_at).getTime() : 0
          const tb = b.checked_in_at ? new Date(b.checked_in_at).getTime() : 0
          return ta - tb
        }),
    [bookings],
  )

  const readyForCheckIn = useMemo(
    () =>
      bookings
        .filter(canCheckInToday)
        .sort((a, b) => (a.preferred_time ?? '').localeCompare(b.preferred_time ?? '')),
    [bookings],
  )

  const patchBooking = (id: string, patch: Partial<TodayBooking>) => {
    setBookings((prev) => prev.map((b) => (b.id === id ? { ...b, ...patch } : b)))
  }

  const handleCheckIn = (booking: TodayBooking) => {
    setErrorMessage(null)
    setPendingId(booking.id)
    startAction(async () => {
      const res = await checkIn(booking.id)
      setPendingId(null)
      if (res.error) {
        setErrorMessage(res.error)
        return
      }
      patchBooking(booking.id, { checked_in_at: new Date().toISOString() })
      router.refresh()
    })
  }

  const handleCancelCheckIn = (booking: TodayBooking) => {
    setErrorMessage(null)
    setPendingId(booking.id)
    startAction(async () => {
      const res = await cancelCheckIn(booking.id)
      setPendingId(null)
      if (res.error) {
        setErrorMessage(res.error)
        return
      }
      setCancelCheckInTarget(null)
      patchBooking(booking.id, { checked_in_at: null })
      router.refresh()
    })
  }

  const cancelCheckInPending = cancelCheckInTarget != null && pendingId === cancelCheckInTarget.id

  const hasAny = waiting.length > 0 || readyForCheckIn.length > 0

  return (
    <div className="flex min-h-0 flex-col gap-6 pb-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="mb-1 flex items-center gap-2">
            <UserCheck className="h-5 w-5 text-amber-600 dark:text-amber-400" aria-hidden />
            <h1 className="text-2xl font-bold tracking-tight text-on-surface">Check-in</h1>
          </div>
          <p className="text-sm text-on-surface-variant">
            Sala de espera e check-in das consultas de hoje.
          </p>
        </div>
        <Link
          href="/p/dashboard/agenda"
          className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-outline-variant/50 px-4 py-2.5 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-container-high"
        >
          <CalendarDays className="h-4 w-4" aria-hidden />
          Ver agenda
        </Link>
      </header>

      {errorMessage ? (
        <p className="rounded-xl border border-error/30 bg-error-container/20 px-4 py-3 text-sm font-medium text-error">
          {errorMessage}
        </p>
      ) : null}

      {waiting.length > 0 ? (
        <section className="overflow-hidden rounded-3xl border-2 border-amber-400/50 bg-gradient-to-br from-amber-50 to-orange-50/60 shadow-sm dark:border-amber-600/40 dark:from-amber-950/40 dark:to-orange-950/20">
          <div className="flex items-center gap-2.5 border-b border-amber-300/40 px-5 py-4 dark:border-amber-700/35">
            <span className="relative flex h-2.5 w-2.5 shrink-0">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-500 opacity-60" />
              <span className="relative inline-flex h-full w-full rounded-full bg-amber-500" />
            </span>
            <h2 className="text-base font-bold text-amber-950 dark:text-amber-50">
              Aguardando atendimento
              <span className="ml-2 font-semibold text-amber-800/90 dark:text-amber-200/90">
                ({waiting.length})
              </span>
            </h2>
          </div>
          <ul className="divide-y divide-amber-300/30 dark:divide-amber-700/30">
            {waiting.map((booking) => (
              <li key={booking.id} className={`px-5 py-4 ${BOOKING_WAITING_ROW}`}>
                <WaitingRow
                  booking={booking}
                  pending={pendingId === booking.id}
                  onStart={() => router.push(attendanceSessionUrl(booking.id))}
                  onCancelCheckIn={() => setCancelCheckInTarget(booking)}
                  hideStartSession={isTempProfessional}
                />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {readyForCheckIn.length > 0 ? (
        <section className="overflow-hidden rounded-3xl border border-outline-variant/40 bg-surface-container-lowest shadow-ambient">
          <div className="border-b border-outline-variant/30 px-5 py-4">
            <h2 className="text-base font-bold text-on-surface">
              Consultas de hoje — check-in disponível
              <span className="ml-2 text-sm font-semibold text-on-surface-variant">
                ({readyForCheckIn.length})
              </span>
            </h2>
          </div>
          <ul className="divide-y divide-outline-variant/20">
            {readyForCheckIn.map((booking) => (
              <li key={booking.id} className="px-5 py-4 hover:bg-surface-variant/20">
                <ScheduledRow
                  booking={booking}
                  pending={pendingId === booking.id}
                  onCheckIn={() => handleCheckIn(booking)}
                />
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {!hasAny ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-outline-variant/40 bg-surface-container-lowest px-6 py-16 text-center shadow-ambient">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-surface-container-high">
            <UserCheck className="h-7 w-7 text-outline" aria-hidden />
          </div>
          <p className="text-base font-semibold text-on-surface">Nenhum check-in pendente hoje</p>
          <p className="mt-2 max-w-sm text-sm text-on-surface-variant">
            Quando um paciente fizer check-in ou houver consulta confirmada para hoje, ela aparecerá aqui.
          </p>
          <Link
            href="/p/dashboard/agenda"
            className="mt-6 cursor-pointer rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-on-primary hover:opacity-90"
          >
            Abrir agenda
          </Link>
        </div>
      ) : null}

      <ActionConfirmDialog
        open={cancelCheckInTarget != null}
        title="Cancelar check-in"
        description="Cancelar o check-in desta consulta?"
        confirmLabel="Sim, cancelar check-in"
        isPending={cancelCheckInPending}
        titleId={
          cancelCheckInTarget
            ? `cancel-checkin-title-${cancelCheckInTarget.id}`
            : 'cancel-checkin-title'
        }
        onConfirm={() => {
          if (cancelCheckInTarget) handleCancelCheckIn(cancelCheckInTarget)
        }}
        onCancel={() => {
          if (!cancelCheckInPending) setCancelCheckInTarget(null)
        }}
      />
    </div>
  )
}

function WaitingRow({
  booking,
  pending,
  onStart,
  onCancelCheckIn,
  hideStartSession,
}: {
  booking: TodayBooking
  pending: boolean
  onStart: () => void
  onCancelCheckIn: () => void
  hideStartSession?: boolean
}) {
  const today = getTodayDateSaoPaulo()
  const showDate = booking.preferred_date && booking.preferred_date !== today

  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="truncate text-lg font-bold text-on-surface">{booking.patient_name}</p>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-on-surface-variant">
          {showDate && booking.preferred_date ? (
            <span className="font-semibold text-on-surface">{formatBookingDateShort(booking.preferred_date)}</span>
          ) : null}
          {booking.preferred_time ? (
            <span className="inline-flex items-center gap-1 tabular-nums">
              <Clock3 className="h-3.5 w-3.5" aria-hidden />
              {formatTime(booking.preferred_time)}
            </span>
          ) : null}
          {booking.checked_in_at ? (
            <span className="font-semibold text-amber-800 dark:text-amber-300">
              Check-in {formatCheckInTime(booking.checked_in_at)}
            </span>
          ) : null}
          {booking.service_name ? <span>{booking.service_name}</span> : null}
        </div>
        <p className="mt-1.5 text-xs font-bold uppercase tracking-wide text-amber-700 dark:text-amber-400">
          {BOOKING_WAITING_LABEL}
        </p>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">
        <button
          type="button"
          disabled={pending}
          onClick={onCancelCheckIn}
          className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-outline-variant/60 px-3.5 py-2.5 text-sm font-semibold text-on-surface-variant transition-colors hover:bg-surface-container-high disabled:cursor-not-allowed disabled:opacity-50"
        >
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Undo2 className="h-4 w-4" />}
          Cancelar check-in
        </button>
        {!hideStartSession ? (
          <button
            type="button"
            disabled={pending}
            onClick={onStart}
            className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2.5 text-sm font-bold text-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-amber-500 dark:text-amber-950"
          >
            <Play className="h-4 w-4" aria-hidden />
            Iniciar atendimento
          </button>
        ) : null}
      </div>
    </div>
  )
}

function ScheduledRow({
  booking,
  pending,
  onCheckIn,
}: {
  booking: TodayBooking
  pending: boolean
  onCheckIn: () => void
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="truncate text-base font-semibold text-on-surface">{booking.patient_name}</p>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-on-surface-variant">
          {booking.preferred_time ? (
            <span className="inline-flex items-center gap-1 tabular-nums font-medium text-on-surface">
              <Clock3 className="h-3.5 w-3.5" aria-hidden />
              {formatTime(booking.preferred_time)}
            </span>
          ) : null}
          {booking.service_name ? <span>{booking.service_name}</span> : null}
          {booking.professional_name ? <span>{booking.professional_name}</span> : null}
        </div>
      </div>
      <button
        type="button"
        disabled={pending}
        onClick={onCheckIn}
        className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {pending ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <UserCheck className="h-4 w-4" aria-hidden />
        )}
        {pending ? 'Registrando…' : 'Fazer check-in'}
      </button>
    </div>
  )
}
