'use client'

import type { BillingPaymentRow } from '@/lib/billing/asaas/billing-overview'
import { CancelPendingPaymentButton } from '@/components/plans/CancelPendingPaymentButton'

function paymentStatusClass(status: string, isPending: boolean): string {
  if (status === 'SUBSCRIPTION_CANCELLED') {
    return 'border-amber-500/35 bg-amber-500/12 text-amber-900 dark:text-amber-300'
  }
  if (status === 'DOWNGRADE_SCHEDULED') {
    return 'border-orange-500/35 bg-orange-500/12 text-orange-900 dark:text-orange-300'
  }
  if (status === 'COUPON_FREE_MONTHS') {
    return 'border-primary/35 bg-primary/12 text-primary dark:text-primary-fixed'
  }
  if (isPending || status === 'OVERDUE') {
    return 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300'
  }
  if (status === 'CONFIRMED' || status === 'RECEIVED') {
    return 'border-green-200 bg-green-100 text-green-700 dark:border-green-700 dark:bg-green-900/30 dark:text-green-400'
  }
  if (status === 'REFUNDED') {
    return 'border-outline-variant/40 bg-surface-container-high/50 text-outline'
  }
  return 'border-outline-variant/30 bg-surface-container-high/40 text-on-surface-variant'
}

function paymentCancelLabel(payment: BillingPaymentRow): string {
  const description = payment.description?.trim() || 'Assinatura KLIEEN'
  return `${payment.valueLabel} — ${description}`
}

type Props = {
  businessId: string
  payments: BillingPaymentRow[]
  paymentsError: string | null
  emptyMessage?: string
}

export function BillingPaymentHistoryTable({
  businessId,
  payments,
  paymentsError,
  emptyMessage = 'Nenhuma cobrança registrada ainda.',
}: Props) {
  if (paymentsError) {
    return <p className="text-xs text-outline">{paymentsError}</p>
  }

  if (payments.length === 0) {
    return <p className="text-xs text-on-surface-variant">{emptyMessage}</p>
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-outline-variant/25">
      <table className="min-w-full text-left text-xs">
        <thead className="bg-surface-container-high/50 text-[10px] font-semibold uppercase tracking-wide text-outline">
          <tr>
            <th className="px-3 py-2">Data</th>
            <th className="px-3 py-2">Descrição</th>
            <th className="px-3 py-2">Valor</th>
            <th className="px-3 py-2">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-outline-variant/20">
          {payments.map((payment) => (
            <tr key={payment.id} className="bg-surface-container-lowest/40">
              <td className="whitespace-nowrap px-3 py-2.5 text-on-surface">
                {payment.paymentDateLabel ?? payment.dueDateLabel ?? '—'}
              </td>
              <td
                className="max-w-[14rem] truncate px-3 py-2.5 text-on-surface-variant sm:max-w-xs md:max-w-sm lg:max-w-md"
                title={payment.description ?? undefined}
              >
                {payment.description ?? 'Assinatura KLIEEN'}
              </td>
              <td className="whitespace-nowrap px-3 py-2.5 font-semibold text-on-surface">
                {payment.valueLabel}
              </td>
              <td className="px-3 py-2.5">
                <div className="flex items-center gap-1.5">
                  <span
                    className={[
                      'inline-flex rounded-full border px-2 py-0.5 text-[10px] font-bold',
                      paymentStatusClass(payment.status, payment.isPending),
                    ].join(' ')}
                  >
                    {payment.statusLabel}
                  </span>
                  {payment.canCancel ? (
                    <CancelPendingPaymentButton
                      businessId={businessId}
                      paymentId={payment.id}
                      paymentLabel={paymentCancelLabel(payment)}
                    />
                  ) : null}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
