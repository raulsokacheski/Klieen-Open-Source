'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2, X } from 'lucide-react'
import { cancelPendingBillingPaymentAction } from '@/lib/billing/asaas/cancel-pending-payment'

function CancelPendingPaymentModal({
  open,
  paymentLabel,
  pending,
  error,
  onClose,
  onConfirm,
}: {
  open: boolean
  paymentLabel: string
  pending: boolean
  error: string | null
  onClose: () => void
  onConfirm: () => void
}) {
  if (!open) return null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="cancel-pending-payment-title"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-inverse-surface/50 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget && !pending) onClose()
      }}
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-outline-variant/30 bg-surface-container-lowest shadow-xl">
        <div className="flex items-start gap-3 border-b border-outline-variant/25 p-5">
          <div className="min-w-0 flex-1 pt-0.5">
            <h2 id="cancel-pending-payment-title" className="text-base font-bold text-on-surface">
              Cancelar cobrança pendente?
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-on-surface-variant">
              A cobrança <span className="font-semibold text-on-surface">{paymentLabel}</span> será
              cancelada. Você poderá iniciar um novo pagamento quando quiser.
            </p>
            {error ? (
              <p className="mt-2 text-sm font-medium text-error" role="alert">
                {error}
              </p>
            ) : null}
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

type Props = {
  businessId: string
  paymentId: string
  paymentLabel: string
  className?: string
  title?: string
}

export function CancelPendingPaymentButton({
  businessId,
  paymentId,
  paymentLabel,
  className = '',
  title = 'Cancelar cobrança pendente',
}: Props) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function handleConfirm() {
    setError(null)
    startTransition(async () => {
      const result = await cancelPendingBillingPaymentAction({ businessId, paymentId })
      if ('error' in result) {
        setError(result.error)
        return
      }
      setOpen(false)
      router.refresh()
    })
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setError(null)
          setOpen(true)
        }}
        disabled={isPending}
        title={title}
        aria-label={title}
        className={[
          'inline-flex cursor-pointer items-center justify-center rounded-md p-1 text-outline transition hover:bg-surface-container-high hover:text-error disabled:opacity-50',
          className,
        ].join(' ')}
      >
        {isPending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <X className="h-3.5 w-3.5" />}
      </button>

      <CancelPendingPaymentModal
        open={open}
        paymentLabel={paymentLabel}
        pending={isPending}
        error={error}
        onClose={() => {
          if (!isPending) setOpen(false)
        }}
        onConfirm={handleConfirm}
      />
    </>
  )
}
