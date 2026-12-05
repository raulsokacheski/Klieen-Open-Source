import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import type { BillingMonthSummary } from '@/lib/actions/billing-analytics'
import {
  BILLING_PAYMENT_METHOD_LABELS,
  type BillingPaymentMethod,
} from '@/lib/consultation-billing'
import { DashboardCard } from '@/components/dashboard/shared/DashboardCard'
import { DashboardSectionHeader } from '@/components/dashboard/shared/DashboardSectionHeader'
import {
  billingMethodEntries,
  formatMoneyCents,
} from '@/lib/dashboard/billing-display'

type Props = {
  summary: BillingMonthSummary
  financeiroHref?: string
  className?: string
}

export function BillingPaymentMethodsCard({
  summary,
  financeiroHref,
  className = '',
}: Props) {
  const entries = billingMethodEntries(summary.byMethod)
  const total = entries.reduce((acc, [, v]) => acc + v.cents, 0)

  return (
    <DashboardCard className={`flex h-full min-w-0 flex-col ${className}`}>
      <DashboardSectionHeader
        title="Por forma de pagamento"
        sub="Distribuição da receita cobrada no período."
        action={
          financeiroHref ? (
            <Link
              href={financeiroHref}
              className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              Lançamentos
              <ArrowRight className="h-3 w-3" aria-hidden />
            </Link>
          ) : undefined
        }
      />

      {entries.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-outline-variant/50 bg-surface-container-low/30 px-5 py-10 text-center">
          <p className="text-sm font-medium text-on-surface">Nenhuma cobrança registrada</p>
          <p className="mt-1 text-xs text-on-surface-variant">
            Ao concluir consultas, registre valor e forma de pagamento.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-outline-variant/30">
          {entries.map(([method, v]) => {
            const pct = total > 0 ? Math.round((v.cents / total) * 100) : 0
            return (
              <li key={method} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-on-surface">
                    {BILLING_PAYMENT_METHOD_LABELS[method as BillingPaymentMethod]}
                  </p>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-container-high">
                    <div
                      className="h-full rounded-full bg-primary transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <p className="mt-1 text-[10px] text-on-surface-variant">
                    {v.count} {v.count === 1 ? 'lançamento' : 'lançamentos'} · {pct}%
                  </p>
                </div>
                <span className="shrink-0 text-sm font-bold tabular-nums text-on-surface">
                  {formatMoneyCents(v.cents)}
                </span>
              </li>
            )
          })}
          <li className="flex items-baseline justify-between gap-3 border-t border-outline-variant/30 pt-4">
            <span className="text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
              Total
            </span>
            <span className="text-base font-bold tabular-nums text-primary">
              {formatMoneyCents(total)}
            </span>
          </li>
        </ul>
      )}

      {(summary.billingPendingCount > 0 || summary.notChargedCount > 0) && (
        <p className="mt-4 text-xs leading-relaxed text-on-surface-variant border-t border-outline-variant/25 pt-4">
          <span className="font-semibold text-on-surface">{summary.billingPendingCount}</span>{' '}
          com bilhetagem pendente ·{' '}
          <span className="font-semibold text-on-surface">{summary.notChargedCount}</span>{' '}
          marcadas como não cobradas.
        </p>
      )}
    </DashboardCard>
  )
}
