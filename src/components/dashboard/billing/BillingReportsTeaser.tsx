import Link from 'next/link'
import { ArrowRight, AlertTriangle, Wallet } from 'lucide-react'
import type { BillingMonthSummary } from '@/lib/actions/billing-analytics'
import { DashboardCard } from '@/components/dashboard/shared/DashboardCard'
import {
  formatDeltaPctLabel,
  formatMoneyCents,
  monthYmLabel,
  revenueDeltaPct,
} from '@/lib/dashboard/billing-display'

type Props = {
  summary: BillingMonthSummary
  financeiroHref: string
}

/**
 * Resumo mínimo de cobrança para Relatórios e Home — o detalhe fica em Financeiro.
 */
export function BillingReportsTeaser({ summary, financeiroHref }: Props) {
  const delta = revenueDeltaPct(summary)
  const needsAttention = summary.billingPendingCount > 0

  return (
    <DashboardCard
      variant="secondary"
      className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex min-w-0 items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-primary/10">
          <Wallet className="h-5 w-5 text-primary" aria-hidden />
        </div>
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-widest text-outline">
            Cobrança · {monthYmLabel(summary.monthYm)}
          </p>
          <p className="mt-0.5 text-sm font-semibold text-on-surface">
            {formatMoneyCents(summary.totalChargedCents)}{' '}
            <span className="font-normal text-on-surface-variant">cobrados no mês</span>
          </p>
          <p className="mt-1 text-xs text-on-surface-variant">
            {formatDeltaPctLabel(delta)}
            {needsAttention && (
              <>
                {' · '}
                <span className="inline-flex items-center gap-0.5 font-medium text-amber-700 dark:text-amber-400">
                  <AlertTriangle className="h-3 w-3" aria-hidden />
                  {summary.billingPendingCount} pendente
                  {summary.billingPendingCount === 1 ? '' : 's'}
                </span>
              </>
            )}
          </p>
        </div>
      </div>

      <Link
        href={financeiroHref}
        className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary hover:opacity-95 sm:self-center"
      >
        Abrir financeiro
        <ArrowRight className="h-4 w-4" aria-hidden />
      </Link>
    </DashboardCard>
  )
}
