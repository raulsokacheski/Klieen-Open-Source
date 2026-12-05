'use client'

import { Loader2 } from 'lucide-react'

type GeneratePrescriptionPromptDialogProps = {
  open: boolean
  isPending?: boolean
  onConfirm: () => void
  onDecline: () => void
}

export function GeneratePrescriptionPromptDialog({
  open,
  isPending = false,
  onConfirm,
  onDecline,
}: GeneratePrescriptionPromptDialogProps) {
  if (!open) return null

  return (
    <div
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center sm:p-4 bg-inverse-surface/50 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="generate-rx-prompt-title"
    >
      <button
        type="button"
        className="absolute inset-0 cursor-default"
        aria-label="Fechar"
        onClick={() => !isPending && onDecline()}
      />
      <div className="relative z-10 m-0 w-full max-w-md rounded-t-3xl border border-outline-variant/40 bg-surface-container-lowest p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-ambient sm:m-4 sm:rounded-3xl sm:pb-6">
        <h2 id="generate-rx-prompt-title" className="text-base font-bold text-on-surface pr-6">
          Gerar receita?
        </h2>
        <p className="mt-2 text-sm text-on-surface-variant">
          Deseja gerar uma receita com o grau prescrito (RX final) desta ficha? Você pode
          pular e gerar depois, se preferir.
        </p>
        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onDecline}
            disabled={isPending}
            className="cursor-pointer rounded-xl border border-outline-variant/50 bg-surface px-4 py-2.5 text-sm font-semibold text-on-surface hover:bg-surface-container disabled:opacity-50"
          >
            Agora não
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isPending}
            className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary hover:bg-primary/90 disabled:opacity-50"
          >
            {isPending ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Gerando…
              </>
            ) : (
              'Sim, gerar receita'
            )}
          </button>
        </div>
      </div>
    </div>
  )
}
