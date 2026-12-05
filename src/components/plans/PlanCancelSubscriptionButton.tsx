'use client'

import { useState, useTransition } from 'react'
import { AlertTriangle, Loader2, X } from 'lucide-react'
import { cancelBusinessAsaasSubscriptionAction } from '@/lib/billing/asaas/cancel'

type Props = {
  businessId: string
  planName: string
}

function CancelConfirmModal({
  open,
  planName,
  pending,
  onClose,
  onConfirm,
}: {
  open: boolean
  planName: string
  pending: boolean
  onClose: () => void
  onConfirm: () => void
}) {
  if (!open) return null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cancel-subscription-title"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-inverse-surface/50 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget && !pending) onClose()
      }}
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-error/20 bg-surface-container-lowest shadow-xl">
        <div className="flex items-start gap-3 border-b border-error/15 p-5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-error/15 text-error">
            <AlertTriangle className="h-5 w-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1 pt-0.5">
            <h2 id="cancel-subscription-title" className="text-base font-bold text-on-surface">
              Confirmar cancelamento?
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-on-surface-variant">
              O plano <span className="font-semibold text-on-surface">{planName}</span> deixará de ser
              cobrado automaticamente. Você mantém o acesso até o fim do ciclo já pago; depois o negócio
              volta ao <span className="font-semibold text-on-surface">Grátis</span>.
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
            className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-error px-4 py-2.5 text-sm font-bold text-on-error transition hover:brightness-95 disabled:opacity-60"
          >
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {pending ? 'Cancelando…' : 'Confirmar cancelamento'}
          </button>
        </div>
      </div>
    </div>
  )
}

export function PlanCancelSubscriptionButton({ businessId, planName }: Props) {
  const [confirmed, setConfirmed] = useState(false)
  const [showConfirmModal, setShowConfirmModal] = useState(false)
  const [isPending, startTransition] = useTransition()

  function submitCancellation() {
    const formData = new FormData()
    formData.set('business_id', businessId)
    startTransition(async () => {
      await cancelBusinessAsaasSubscriptionAction(formData)
    })
  }

  if (!confirmed) {
    return (
      <button
        type="button"
        onClick={() => setConfirmed(true)}
        className="inline-flex cursor-pointer items-center justify-center rounded-xl border border-outline-variant/40 px-3 py-2 text-xs font-semibold text-outline transition hover:bg-surface-container-high/60"
      >
        Cancelar assinatura
      </button>
    )
  }

  return (
    <>
      <div className="flex flex-col items-stretch gap-2 rounded-xl border border-error/20 bg-error-container/5 p-3 sm:items-end">
        <p className="text-xs leading-relaxed text-on-surface-variant">
          A cobrança recorrente será encerrada no Asaas. Você mantém o plano{' '}
          <span className="font-semibold text-on-surface">{planName}</span> até o fim do ciclo já pago;
          depois o negócio volta ao <span className="font-semibold text-on-surface">Grátis</span>{' '}
          automaticamente.
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setConfirmed(false)}
            disabled={isPending}
            className="inline-flex cursor-pointer items-center justify-center rounded-lg border border-outline-variant/40 px-3 py-1.5 text-xs font-semibold text-on-surface-variant hover:bg-surface-container-high/60 disabled:opacity-50"
          >
            Voltar
          </button>
          <button
            type="button"
            onClick={() => setShowConfirmModal(true)}
            disabled={isPending}
            className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-error/30 bg-error-container/10 px-3 py-2 text-xs font-bold text-error transition hover:bg-error-container/20 disabled:opacity-60"
          >
            {isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
            {isPending ? 'Cancelando…' : `Cancelar assinatura ${planName}`}
          </button>
        </div>
      </div>

      <CancelConfirmModal
        open={showConfirmModal}
        planName={planName}
        pending={isPending}
        onClose={() => {
          if (!isPending) setShowConfirmModal(false)
        }}
        onConfirm={submitCancellation}
      />
    </>
  )
}
