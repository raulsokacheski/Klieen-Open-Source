'use client'

import { useCallback, useState, useTransition } from 'react'
import { CalendarDays, CalendarX, Loader2, X } from 'lucide-react'
import { addClosedDate } from '@/lib/actions/schedule'
import { coalescedRouterRefresh } from '@/lib/navigation/coalesced-router-refresh'

type RefreshableRouter = {
  refresh: () => void
}

const FIELD_CLASS =
  'mt-1 w-full rounded-lg border border-outline-variant/40 bg-surface-container-high px-3 py-2 text-sm text-on-surface placeholder:text-outline transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25'

function formatCloseDayDateShort(isoDate: string): string {
  const raw = isoDate.slice(0, 10)
  const [y, m, d] = raw.split('-').map(Number)
  if (!y || !m || !d) return isoDate
  const date = new Date(y, m - 1, d)
  return date.toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short' })
}

export type CloseDayDialogProps = {
  date: string
  reason: string
  pending: boolean
  canSubmit: boolean
  onReasonChange: (value: string) => void
  onClose: () => void
  onSubmit: () => void
}

export function CloseDayDialog({
  date,
  reason,
  pending,
  canSubmit,
  onReasonChange,
  onClose,
  onSubmit,
}: CloseDayDialogProps) {
  return (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-inverse-surface/50 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onPointerDown={onClose}
    >
      <div
        className="w-full max-w-md overflow-hidden rounded-t-2xl border border-outline-variant/40 bg-surface-container-lowest shadow-2xl sm:rounded-2xl"
        onPointerDown={(ev) => ev.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="close-day-dialog-title"
      >
        <div className="flex items-start justify-between gap-2 border-b border-outline-variant/20 px-4 py-3">
          <div className="flex min-w-0 items-start gap-2.5">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-red-500/12 text-red-700 dark:text-red-300">
              <CalendarX className="h-4 w-4" aria-hidden />
            </span>
            <div className="min-w-0">
              <h3 id="close-day-dialog-title" className="text-sm font-bold text-on-surface sm:text-base">
                Fechar agenda neste dia
              </h3>
              <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] text-on-surface-variant">
                <CalendarDays className="inline h-3 w-3 shrink-0 text-primary" aria-hidden />
                <span>{formatCloseDayDateShort(date)}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-outline transition-colors hover:bg-surface-container-high hover:text-on-surface"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 px-4 py-3">
          <p className="text-sm leading-snug text-on-surface-variant">
            O agendamento público deixa de oferecer horários nesta data. Informe o motivo para facilitar a
            visualização na agenda.
          </p>

          <label className="block">
            <span className="text-[11px] font-medium text-on-surface">Motivo (opcional)</span>
            <textarea
              value={reason}
              onChange={(ev) => onReasonChange(ev.target.value)}
              rows={3}
              maxLength={500}
              autoFocus
              placeholder="Ex.: feriado, folga, congresso, manutenção…"
              className={`${FIELD_CLASS} min-h-[5rem] resize-none`}
            />
          </label>
        </div>

        <div className="flex gap-2 border-t border-outline-variant/20 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            className="min-h-[42px] flex-1 cursor-pointer rounded-lg border border-outline-variant/40 px-3 py-2 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-container-high"
            onClick={onClose}
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={pending || !canSubmit}
            className="inline-flex min-h-[42px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-on-primary transition-opacity hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50"
            onClick={onSubmit}
          >
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Confirmar fechamento
          </button>
        </div>
      </div>
    </div>
  )
}

type UseCloseAgendaDayOptions = {
  selectedProfId: string | null | undefined
  router: RefreshableRouter
  showNotice: (message: string) => void
  onDayMarkedClosed?: (isoDate: string) => void
}

export function useCloseAgendaDay({
  selectedProfId,
  router,
  showNotice,
  onDayMarkedClosed,
}: UseCloseAgendaDayOptions) {
  const [date, setDate] = useState<string | null>(null)
  const [reason, setReason] = useState('')
  const [pending, startPending] = useTransition()

  const open = useCallback((isoDate: string) => {
    setReason('')
    setDate(isoDate)
  }, [])

  const close = useCallback(() => {
    setDate(null)
    setReason('')
  }, [])

  const submit = useCallback(() => {
    if (!date || !selectedProfId) {
      showNotice(
        'Selecione um profissional na agenda — o bloqueio de dia é apenas da agenda dele.',
      )
      return
    }
    const targetDate = date
    startPending(async () => {
      const fd = new FormData()
      fd.set('date', targetDate)
      fd.set('reason', reason.trim() || 'Dia fechado (agenda)')
      fd.set('professional_id', selectedProfId)
      const result = await addClosedDate(undefined, fd)
      if (result && 'error' in result && result.error) {
        showNotice(result.error)
        return
      }
      setDate(null)
      setReason('')
      onDayMarkedClosed?.(targetDate)
      coalescedRouterRefresh(router)
    })
  }, [date, onDayMarkedClosed, reason, router, selectedProfId, showNotice])

  return {
    date,
    reason,
    setReason,
    pending,
    open,
    close,
    submit,
    canSubmit: Boolean(selectedProfId),
  }
}
