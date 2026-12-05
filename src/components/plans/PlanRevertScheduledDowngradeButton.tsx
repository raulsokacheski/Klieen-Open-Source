'use client'

import { useState, useTransition } from 'react'
import { Loader2, RotateCcw, X } from 'lucide-react'
import { revertBusinessScheduledPlanDowngradeAction } from '@/lib/billing/asaas/revert-scheduled-downgrade'

type Props = {
  businessId: string
  currentPlanName: string
  targetPlanName: string
  expiresAtLabel: string | null
}

function RevertConfirmModal({
  open,
  currentPlanName,
  targetPlanName,
  expiresAtLabel,
  pending,
  onClose,
  onConfirm,
}: {
  open: boolean
  currentPlanName: string
  targetPlanName: string
  expiresAtLabel: string | null
  pending: boolean
  onClose: () => void
  onConfirm: () => void
}) {
  if (!open) return null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="revert-downgrade-title"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-inverse-surface/50 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget && !pending) onClose()
      }}
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-primary/20 bg-surface-container-lowest shadow-xl">
        <div className="flex items-start gap-3 border-b border-primary/15 p-5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
            <RotateCcw className="h-5 w-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1 pt-0.5">
            <h2 id="revert-downgrade-title" className="text-base font-bold text-on-surface">
              Manter o plano {currentPlanName}?
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-on-surface-variant">
              O downgrade para <span className="font-semibold text-on-surface">{targetPlanName}</span> será
              cancelado e a cobrança recorrente do plano{' '}
              <span className="font-semibold text-on-surface">{currentPlanName}</span> será reativada no Asaas.
              {expiresAtLabel
                ? ` A próxima renovação está prevista para ${expiresAtLabel}.`
                : ' A renovação mensal volta a valer normalmente.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={pending}
            className="cursor-pointer rounded-lg p-1 text-on-surface-variant hover:bg-surface-container-high disabled:opacity-50"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex flex-col-reverse gap-2 p-4 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={pending}
            className="cursor-pointer rounded-xl border border-outline-variant/40 px-4 py-2.5 text-sm font-semibold text-on-surface-variant hover:bg-surface-container-high disabled:opacity-50"
          >
            Voltar
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={pending}
            className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl gradient-primary px-4 py-2.5 text-sm font-bold text-on-primary transition hover:brightness-105 disabled:opacity-60"
          >
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {pending ? 'Revertendo…' : 'Manter plano atual'}
          </button>
        </div>
      </div>
    </div>
  )
}

export function PlanRevertScheduledDowngradeButton({
  businessId,
  currentPlanName,
  targetPlanName,
  expiresAtLabel,
}: Props) {
  const [showConfirmModal, setShowConfirmModal] = useState(false)
  const [isPending, startTransition] = useTransition()

  function submitRevert() {
    const formData = new FormData()
    formData.set('business_id', businessId)
    startTransition(async () => {
      await revertBusinessScheduledPlanDowngradeAction(formData)
    })
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowConfirmModal(true)}
        disabled={isPending}
        className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-primary/30 bg-primary/5 px-3 py-2 text-xs font-bold text-primary transition hover:bg-primary/10 disabled:opacity-60"
      >
        {isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />}
        {isPending ? 'Revertendo…' : 'Manter plano atual'}
      </button>

      <RevertConfirmModal
        open={showConfirmModal}
        currentPlanName={currentPlanName}
        targetPlanName={targetPlanName}
        expiresAtLabel={expiresAtLabel}
        pending={isPending}
        onClose={() => {
          if (!isPending) setShowConfirmModal(false)
        }}
        onConfirm={submitRevert}
      />
    </>
  )
}
