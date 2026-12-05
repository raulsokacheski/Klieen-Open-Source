'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Loader2 } from 'lucide-react'

type ActionConfirmDialogProps = {
  open: boolean
  title: string
  description: string
  confirmLabel: string
  cancelLabel?: string
  isPending?: boolean
  titleId?: string
  /** Centraliza na tela em todos os breakpoints (padrão: rodapé no mobile). */
  centered?: boolean
  onConfirm: () => void
  onCancel: () => void
}

export function ActionConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = 'Não, voltar',
  isPending = false,
  titleId = 'action-confirm-title',
  centered = false,
  onConfirm,
  onCancel,
}: ActionConfirmDialogProps) {
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  if (!open || !mounted) return null

  return createPortal(
    <div
      className={`fixed inset-0 z-[200] flex justify-center p-4 bg-inverse-surface/50 backdrop-blur-sm ${
        centered ? 'items-center' : 'items-end sm:items-center'
      }`}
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
      <div
        className={`relative z-10 m-0 w-full max-w-md border border-outline-variant/40 bg-surface-container-lowest p-6 shadow-ambient ${
          centered
            ? 'rounded-3xl'
            : 'rounded-t-3xl pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:rounded-3xl sm:pb-6'
        }`}
      >
        <h2 id={titleId} className="text-base font-bold text-on-surface pr-6">
          {title}
        </h2>
        <p className="mt-2 text-sm text-on-surface-variant">{description}</p>
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-between sm:w-full">
          <button
            type="button"
            onClick={onConfirm}
            disabled={isPending}
            className="rounded-xl bg-error px-4 py-2.5 text-sm font-semibold text-on-error hover:brightness-95 cursor-pointer disabled:opacity-50 inline-flex items-center justify-center gap-2 sm:w-auto w-full"
          >
            {isPending ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Processando…
              </>
            ) : (
              confirmLabel
            )}
          </button>
          <button
            type="button"
            onClick={onCancel}
            disabled={isPending}
            className="rounded-xl border border-outline-variant px-4 py-2.5 text-sm font-semibold text-on-surface hover:bg-surface-variant/50 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed sm:w-auto w-full"
          >
            {cancelLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
