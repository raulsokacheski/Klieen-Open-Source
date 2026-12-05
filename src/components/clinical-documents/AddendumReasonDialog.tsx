'use client'

import { useEffect, useId, useState } from 'react'
import { createPortal } from 'react-dom'
import { Loader2 } from 'lucide-react'

export const ADDENDUM_REASON_MIN_LENGTH = 3

type AddendumReasonDialogProps = {
  open: boolean
  title?: string
  description?: string
  isPending?: boolean
  onConfirm: (reason: string) => void
  onCancel: () => void
}

/** Modal para informar o motivo obrigatório de um adendo/correção. */
export function AddendumReasonDialog({
  open,
  title = 'Corrigir com adendo',
  description = 'O documento original permanece finalizado. Informe o motivo da correção (mínimo 3 caracteres).',
  isPending = false,
  onConfirm,
  onCancel,
}: AddendumReasonDialogProps) {
  const titleId = useId()
  const inputId = useId()
  const [mounted, setMounted] = useState(false)
  const [reason, setReason] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (!open) return
    setReason('')
    setError(null)
  }, [open])

  if (!open || !mounted) return null

  const trimmed = reason.trim()

  return createPortal(
    <div
      className="fixed inset-0 z-[200] flex items-end justify-center bg-inverse-surface/50 p-4 backdrop-blur-sm sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <button
        type="button"
        className="absolute inset-0 cursor-default"
        aria-label="Fechar"
        onClick={() => !isPending && onCancel()}
      />
      <div className="relative z-10 m-0 w-full max-w-md rounded-t-3xl border border-outline-variant/40 bg-surface-container-lowest p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] uppercase shadow-ambient sm:rounded-3xl sm:pb-6">
        <h2 id={titleId} className="pr-6 text-base font-bold text-on-surface">
          {title}
        </h2>
        <p className="mt-2 text-sm text-on-surface-variant">{description}</p>

        <label htmlFor={inputId} className="mt-4 block space-y-1.5">
          <span className="text-xs font-medium text-on-surface-variant">Motivo da correção</span>
          <textarea
            id={inputId}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value.toUpperCase())
              if (error) setError(null)
            }}
            rows={3}
            autoFocus
            autoCapitalize="characters"
            disabled={isPending}
            placeholder="Ex.: correção de grau OD esférico"
            className="w-full resize-y rounded-xl border border-outline-variant/50 bg-surface px-3 py-2.5 text-sm text-on-surface outline-none focus:border-primary focus:ring-1 focus:ring-primary disabled:opacity-60"
          />
        </label>
        {error ? (
          <p className="mt-2 text-xs font-medium text-error" role="alert">
            {error}
          </p>
        ) : (
          <p className="mt-2 text-[11px] text-on-surface-variant">
            Mínimo de {ADDENDUM_REASON_MIN_LENGTH} caracteres.
          </p>
        )}

        <div className="mt-6 flex w-full flex-col-reverse gap-2 sm:flex-row sm:justify-between">
          <button
            type="button"
            onClick={() => {
              if (trimmed.length < ADDENDUM_REASON_MIN_LENGTH) {
                setError(`Informe um motivo com pelo menos ${ADDENDUM_REASON_MIN_LENGTH} caracteres.`)
                return
              }
              onConfirm(trimmed)
            }}
            disabled={isPending}
            className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
          >
            {isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                Abrindo…
              </>
            ) : (
              'Continuar'
            )}
          </button>
          <button
            type="button"
            onClick={onCancel}
            disabled={isPending}
            className="w-full cursor-pointer rounded-xl border border-outline-variant/50 bg-surface px-4 py-2.5 text-sm font-semibold text-on-surface hover:bg-surface-container disabled:opacity-50 sm:w-auto"
          >
            Cancelar
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
