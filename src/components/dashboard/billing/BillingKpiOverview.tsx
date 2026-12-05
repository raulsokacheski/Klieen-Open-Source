import Link from 'next/link'
import { ArrowRight, AlertTriangle, Banknote, CheckCircle2, Receipt, Wallet } from 'lucide-react'
import type { BillingMonthSummary } from '@/lib/actions/billing-analytics'
import { KpiCompactCard } from '@/components/dashboard/shared/KpiCompactCard'
import { KpiHeroCard } from '@/components/dashboard/shared/KpiHeroCard'
import { DashboardSectionHeader } from '@/components/dashboard/shared/DashboardSectionHeader'
import {
  formatDeltaPctLabel,
  formatMoneyCents,
  monthYmLabel,
  revenueDeltaPct,
} from '@/lib/dashboard/billing-display'

type Props = {
  summary: BillingMonthSummary
  /** Link para outra rota (relatórios, home). Omitir na própria página Financeiro. */
  financeiroHref?: string
  sectionTitle?: string
  sectionSub?: string
  showSectionHeader?: boolean
}

export function BillingKpiOverview({
  summary,
  financeiroHref,
  sectionTitle = 'Cobrança',
  sectionSub,
  showSectionHeader = true,
}: Props) {
  const delta = revenueDeltaPct(summary)
  const monthLabel = monthYmLabel(summary.monthYm)
  const sub =
    sectionSub ??
    `Consultas concluídas no mês (data de encerramento quando houver). Referência: ${monthLabel}.`

  const grid = (
    <section className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-12">
      <div className="min-w-0 lg:col-span-5">
        <KpiHeroCard
          kicker={monthLabel}
          label="Receita cobrada"
          value={formatMoneyCents(summary.totalChargedCents)}
          sub={formatDeltaPctLabel(delta)}
          icon={Banknote}
          microItems={[
            {
              label: 'Cobranças',
              value: summary.chargedCount,
              tone: 'success',
            },
            {
              label: 'Concluídas',
              value: summary.doneCount,
              tone: 'primary',
            },
            {
              label: 'Pendentes',
              value: summary.billingPendingCount,
              tone: summary.billingPendingCount > 0 ? 'warning' : 'default',
            },
          ]}
          footer={
            financeiroHref ? (
              <Link
                href={financeiroHref}
                className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-primary hover:underline"
              >
                Ver lançamentos
                <ArrowRight className="h-3.5 w-3.5" aria-hidden />
              </Link>
            ) : undefined
          }
        />
      </div>

      <div className="grid min-w-0 grid-cols-2 gap-2 sm:gap-3 lg:col-span-7 lg:grid-cols-2">
        <KpiCompactCard
          label="Ticket médio"
          value={formatMoneyCents(summary.averageTicketCents)}
          sub={
            summary.chargedCount > 0
              ? `${summary.chargedCount} cobrança${summary.chargedCount === 1 ? '' : 's'}`
              : 'Sem cobranças registradas'
          }
          icon={Receipt}
          tone="tertiary"
        />
        <KpiCompactCard
          label="Bilhetagem pendente"
          value={summary.billingPendingCount}
          sub={
            summary.billingPendingCount === 0
              ? 'Todas com status de cobrança'
              : 'Registrar ao concluir consultas'
          }
          icon={AlertTriangle}
          tone={summary.billingPendingCount > 0 ? 'error' : 'secondary'}
        />
        <KpiCompactCard
          label="Não cobradas"
          value={summary.notChargedCount}
          sub="Marcadas explicitamente"
          icon={Wallet}
          tone="neutral"
        />
        <KpiCompactCard
          label="Consultas concluídas"
          value={summary.doneCount}
          icon={CheckCircle2}
          tone="secondary"
        />
      </div>
    </section>
  )

  if (!showSectionHeader) return grid

  return (
    <section>
      <DashboardSectionHeader
        kicker="Financeiro operacional"
        title={sectionTitle}
        sub={sub}
        action={
          financeiroHref ? (
            <Link
              href={financeiroHref}
              className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              Abrir financeiro
              <ArrowRight className="h-3 w-3" aria-hidden />
            </Link>
          ) : undefined
        }
      />
      {grid}
    </section>
  )
}
