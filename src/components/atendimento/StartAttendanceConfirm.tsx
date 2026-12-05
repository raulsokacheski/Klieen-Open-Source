'use client'

import { Loader2 } from 'lucide-react'

export type StartAttendanceBookingRef = {
  id: string
  preferredDate: string | null
  preferredTime: string | null
  serviceName: string | null
}

function formatDateLabel(isoDate: string | null): string | null {
  if (!isoDate) return null
  const d = new Date(`${isoDate}T12:00:00`)
  if (Number.isNaN(d.getTime())) return isoDate
  return d.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short' })
}

function formatTimeLabel(time: string | null): string | null {
  if (!time) return null
  return time.slice(0, 5)
}

export function StartAttendanceConfirm({
  patientName,
  booking,
  isPending,
  error,
  onConfirm,
  onCancel,
}: {
  patientName: string
  booking: StartAttendanceBookingRef
  isPending: boolean
  error?: string | null
  onConfirm: () => void
  onCancel: () => void
}) {
  const dateLabel = formatDateLabel(booking.preferredDate)
  const timeLabel = formatTimeLabel(booking.preferredTime)
  const slot = [dateLabel, timeLabel].filter(Boolean).join(' · ')

  return (
    <div
      className="fixed inset-0 z-[200] flex items-end justify-center bg-inverse-surface/50 p-4 backdrop-blur-sm sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="start-attendance-title"
    >
      <button
        type="button"
        className="absolute inset-0 cursor-default"
        aria-label="Fechar"
        onClick={() => {
          if (!isPending) onCancel()
        }}
      />
      <div className="relative z-10 m-0 w-full max-w-md rounded-t-3xl border border-outline-variant/40 bg-surface-container-lowest p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-ambient sm:rounded-3xl sm:pb-6">
        <h2 id="start-attendance-title" className="text-base font-bold text-on-surface">
          Iniciar atendimento?
        </h2>
        <p className="mt-3 text-lg font-semibold leading-snug text-on-surface">{patientName}</p>
        {slot || booking.serviceName ? (
          <p className="mt-1 text-sm text-on-surface-variant">
            {[slot, booking.serviceName].filter(Boolean).join(' · ')}
          </p>
        ) : null}
        <p className="mt-3 text-sm text-on-surface-variant">
          Confirme se esta é a paciente certa. O atendimento começa agora.
        </p>
        {error ? (
          <p className="mt-3 rounded-xl border border-error/30 bg-error-container/30 px-3 py-2 text-sm text-error">
            {error}
          </p>
        ) : null}
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
          <button
            type="button"
            onClick={onConfirm}
            disabled={isPending}
            className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
          >
            {isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                Iniciando…
              </>
            ) : (
              'Sim, iniciar atendimento'
            )}
          </button>
          <button
            type="button"
            onClick={onCancel}
            disabled={isPending}
            className="w-full cursor-pointer rounded-xl border border-outline-variant px-4 py-2.5 text-sm font-semibold text-on-surface hover:bg-surface-variant/50 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
          >
            Não, voltar
          </button>
        </div>
      </div>
    </div>
  )
}
