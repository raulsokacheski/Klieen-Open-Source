import Link from 'next/link'
import { Activity, ArrowRight, Calendar, ClipboardList, Play, UserCheck } from 'lucide-react'
import type { TodayBooking } from '@/lib/actions/booking-request'
import { isBookingWaiting, isBookingInSession, isBookingPaused, isBookingPreAttendanceReady, BOOKING_WAITING_LABEL, BOOKING_WAITING_ROW, BOOKING_PAUSED_LABEL, BOOKING_PAUSED_ROW, BOOKING_PRE_READY_LABEL, BOOKING_PRE_READY_ROW, BOOKING_IN_SESSION_LABEL } from '@/lib/booking/booking-waiting-state'
import { patientWorkspaceUrlFromBooking } from '@/lib/patients/patient-workspace-url'
import { STATUS_COLORS, STATUS_LABELS, DOT_COLORS } from './home-booking-meta'
import { formatTime } from './home-format'

export function HomeScheduleSection({
  profBookings,
  showProfessionalLine,
}: {
  profBookings: TodayBooking[]
  showProfessionalLine: boolean
}) {
  const waitingCount = profBookings.filter(isBookingWaiting).length

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-3xl bg-surface-container-lowest shadow-ambient">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-outline-variant/30 px-5 py-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-2">
          <ClipboardList className="h-4 w-4 shrink-0 text-primary" />
          <h2 className="text-base font-bold tracking-tight text-on-surface">Agenda de hoje</h2>
        </div>
        <span className="text-xs font-medium text-on-surface-variant">
          {profBookings.length} {profBookings.length === 1 ? 'consulta' : 'consultas'}
          {waitingCount > 0 ? (
            <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 font-bold text-amber-800 dark:bg-amber-900/40 dark:text-amber-200">
              <UserCheck className="h-3 w-3" aria-hidden />
              {waitingCount} aguardando
            </span>
          ) : null}
        </span>
      </div>

      {profBookings.length === 0 ? (
        <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10">
            <Calendar className="h-6 w-6 text-primary/60" />
          </div>
          <p className="text-sm font-medium text-on-surface">Sem consultas para hoje</p>
          <p className="mt-1 text-xs text-on-surface-variant">
            Sua agenda está livre. Aproveite para responder solicitações pendentes.
          </p>
          <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-center">
            <Link
              href="/p/dashboard/agenda"
              className="cursor-pointer rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary hover:opacity-90"
            >
              Abrir agenda
            </Link>
            <Link
              href="/p/dashboard/requests"
              className="cursor-pointer rounded-xl border border-outline-variant/60 px-4 py-2.5 text-sm font-semibold text-on-surface hover:bg-surface-variant/60"
            >
              Ver solicitações
            </Link>
          </div>
        </div>
      ) : (
        <ul className="divide-y divide-outline-variant/20">
          {profBookings.map((booking) => (
            <ScheduleItem key={booking.id} booking={booking} showProfessionalLine={showProfessionalLine} />
          ))}
        </ul>
      )}
    </div>
  )
}

function ScheduleItem({
  booking,
  showProfessionalLine,
}: {
  booking: TodayBooking
  showProfessionalLine: boolean
}) {
  const isInSession = isBookingInSession(booking)
  const isPreReady = isBookingPreAttendanceReady(booking)
  const isPaused = isBookingPaused(booking) && !isPreReady
  const waiting = isBookingWaiting(booking)
  const profLine =
    showProfessionalLine && booking.professional_name ? booking.professional_name : null

  return (
    <li
      className={[
        'flex items-start gap-3 px-4 py-4 transition-colors sm:gap-4 sm:px-5',
        waiting
          ? BOOKING_WAITING_ROW
          : isPreReady
            ? BOOKING_PRE_READY_ROW
            : isPaused
              ? BOOKING_PAUSED_ROW
              : 'hover:bg-surface-variant/30',
      ].join(' ')}
    >
      <div className="w-11 shrink-0 text-center sm:w-12">
        <span className={`text-sm font-bold tabular-nums ${waiting ? 'text-amber-800 dark:text-amber-200' : 'text-on-surface'}`}>
          {formatTime(booking.preferred_time)}
        </span>
      </div>

      <div className="mt-1 flex shrink-0 flex-col items-center">
        <div
          className={`h-2.5 w-2.5 rounded-full ${waiting ? 'animate-pulse bg-amber-500' : isInSession ? 'animate-pulse bg-secondary' : isPreReady ? 'bg-primary' : isPaused ? 'bg-outline' : DOT_COLORS[booking.status]}`}
        />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-on-surface">{booking.patient_name}</p>
            {waiting ? (
              <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-amber-800 dark:text-amber-200">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-500 opacity-60" />
                  <span className="relative inline-flex h-full w-full rounded-full bg-amber-500" />
                </span>
                {BOOKING_WAITING_LABEL} atendimento
              </p>
            ) : null}
            {profLine && (
              <p className="mt-0.5 truncate text-xs text-on-surface-variant">{profLine}</p>
            )}
            {booking.service_name && (
              <p className="mt-0.5 truncate text-xs text-on-surface-variant">{booking.service_name}</p>
            )}
            {isInSession && (
              <span className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-green-700 dark:text-green-400">
                <Activity className="h-3 w-3" />
                {BOOKING_IN_SESSION_LABEL}
              </span>
            )}
            {isPreReady && (
              <span className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-primary">
                {BOOKING_PRE_READY_LABEL}
              </span>
            )}
            {isPaused && (
              <span className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-on-surface-variant">
                {BOOKING_PAUSED_LABEL}
              </span>
            )}
          </div>
          <div className="flex shrink-0 flex-col items-end gap-2">
            {!waiting ? (
              <span
                className={`whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_COLORS[booking.status]}`}
              >
                {STATUS_LABELS[booking.status]}
              </span>
            ) : (
              <span className="whitespace-nowrap rounded-full bg-amber-600 px-2.5 py-0.5 text-xs font-bold text-white dark:bg-amber-500 dark:text-amber-950">
                {BOOKING_WAITING_LABEL}
              </span>
            )}
            {waiting ? (
              <Link
                href={patientWorkspaceUrlFromBooking(booking)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:opacity-90 dark:bg-amber-500 dark:text-amber-950"
              >
                <Play className="h-3 w-3" aria-hidden />
                Atender
              </Link>
            ) : (
              <Link
                href={patientWorkspaceUrlFromBooking(booking)}
                className="flex h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg text-on-surface-variant transition-colors hover:bg-surface-variant/60 hover:text-primary"
                aria-label={`Abrir detalhes da consulta de ${booking.patient_name}`}
                title="Ver detalhes"
              >
                <ArrowRight className="h-4 w-4" />
              </Link>
            )}
          </div>
        </div>
      </div>
    </li>
  )
}
