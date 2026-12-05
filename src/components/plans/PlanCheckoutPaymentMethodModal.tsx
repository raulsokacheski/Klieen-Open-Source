'use client'

import { CreditCard, Loader2, QrCode, X } from 'lucide-react'
import type { AsaasRecurringBillingType } from '@/lib/billing/asaas/constants'

type Props = {
  open: boolean
  pending: boolean
  planLabel: string
  selected: AsaasRecurringBillingType
  onSelect: (method: AsaasRecurringBillingType) => void
  onClose: () => void
  onConfirm: () => void
}

const OPTIONS: Array<{
  value: AsaasRecurringBillingType
  title: string
  description: string
  icon: typeof CreditCard
}> = [
  {
    value: 'CREDIT_CARD',
    title: 'Cartão de crédito',
    description: 'Somente crédito recorrente (débito automático nas renovações).',
    icon: CreditCard,
  },
  {
    value: 'PIX',
    title: 'PIX',
    description: 'Nova cobrança PIX a cada ciclo, com aviso antes do vencimento.',
    icon: QrCode,
  },
]

export function PlanCheckoutPaymentMethodModal({
  open,
  pending,
  planLabel,
  selected,
  onSelect,
  onClose,
  onConfirm,
}: Props) {
  if (!open) return null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkout-payment-method-title"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-inverse-surface/50 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget && !pending) onClose()
      }}
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-outline-variant/30 bg-surface-container-lowest shadow-xl">
        <div className="flex items-start gap-3 border-b border-outline-variant/25 p-5">
          <div className="min-w-0 flex-1">
            <h2 id="checkout-payment-method-title" className="text-base font-bold text-on-surface">
              Como deseja pagar?
            </h2>
            <p className="mt-1 text-sm text-on-surface-variant">
              Escolha a modalidade para assinar o plano{' '}
              <span className="font-semibold text-on-surface">{planLabel}</span>.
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

        <div className="space-y-2 p-4">
          {OPTIONS.map((option) => {
            const Icon = option.icon
            const active = selected === option.value
            return (
              <button
                key={option.value}
                type="button"
                disabled={pending}
                onClick={() => onSelect(option.value)}
                className={[
                  'flex w-full cursor-pointer items-start gap-3 rounded-xl border px-3 py-3 text-left transition',
                  active
                    ? 'border-primary/40 bg-primary/[0.06] ring-1 ring-primary/20'
                    : 'border-outline-variant/30 bg-surface-container-high/30 hover:border-outline-variant/50',
                  pending ? 'opacity-60' : '',
                ].join(' ')}
              >
                <span
                  className={[
                    'mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg',
                    active ? 'bg-primary-fixed/25 text-primary' : 'bg-surface-container-high text-on-surface-variant',
                  ].join(' ')}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-on-surface">{option.title}</span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-on-surface-variant">
                    {option.description}
                  </span>
                </span>
              </button>
            )
          })}
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-outline-variant/25 p-4 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            disabled={pending}
            className="cursor-pointer rounded-xl border border-outline-variant/40 px-4 py-2.5 text-sm font-semibold text-on-surface-variant hover:bg-surface-container-high disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={pending}
            className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl gradient-primary px-4 py-2.5 text-sm font-bold text-on-primary transition hover:brightness-105 disabled:opacity-60"
          >
            {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {pending ? 'Redirecionando…' : 'Continuar para pagamento'}
          </button>
        </div>
      </div>
    </div>
  )
}
