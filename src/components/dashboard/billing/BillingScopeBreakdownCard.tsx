import { Building2, UserCircle2 } from 'lucide-react'
import type { BillingScopeBreakdownRow } from '@/lib/actions/billing-analytics'
import { DashboardCard } from '@/components/dashboard/shared/DashboardCard'
import { DashboardSectionHeader } from '@/components/dashboard/shared/DashboardSectionHeader'
import { formatMoneyCents } from '@/lib/dashboard/billing-display'

type Props = {
  title: string
  sub: string
  rows: BillingScopeBreakdownRow[]
  variant: 'location' | 'professional'
  className?: string
}

export function BillingScopeBreakdownCard({
  title,
  sub,
  rows,
  variant,
  className = '',
}: Props) {
  const Icon = variant === 'location' ? Building2 : UserCircle2
  const totalCents = rows.reduce((acc, r) => acc + r.totalChargedCents, 0)
  const totalDone = rows.reduce((acc, r) => acc + r.doneCount, 0)

  return (
    <DashboardCard className={`flex h-full min-w-0 flex-col ${className}`}>
      <DashboardSectionHeader
        title={title}
        sub={sub}
        icon={<Icon className="h-5 w-5" aria-hidden />}
      />

      {rows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-outline-variant/50 bg-surface-container-low/30 px-5 py-10 text-center">
          <p className="text-sm font-medium text-on-surface">Nenhuma consulta concluída</p>
          <p className="mt-1 text-xs text-on-surface-variant">
            No período selecionado não há atendimentos finalizados neste agrupamento.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-outline-variant/30">
          {rows.map((row) => {
            const pct = totalCents > 0 ? Math.round((row.totalChargedCents / totalCents) * 100) : 0
            const donePct = totalDone > 0 ? Math.round((row.doneCount / totalDone) * 100) : 0
            return (
              <li key={row.key} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-on-surface">{row.label}</p>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-container-high">
                    <div
                      className="h-full rounded-full bg-secondary transition-all"
                      style={{ width: `${totalCents > 0 ? pct : donePct}%` }}
                    />
                  </div>
                  <p className="mt-1 text-[10px] text-on-surface-variant">
                    {row.doneCount} concluída{row.doneCount === 1 ? '' : 's'}
                    {row.billingPendingCount > 0 && (
                      <>
                        {' · '}
                        <span className="font-medium text-amber-700 dark:text-amber-400">
                          {row.billingPendingCount} cobrança pendente
                        </span>
                      </>
                    )}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-sm font-bold tabular-nums text-on-surface">
                    {formatMoneyCents(row.totalChargedCents)}
                  </p>
                  <p className="text-[10px] text-on-surface-variant tabular-nums">
                    {row.chargedCount} cobrada{row.chargedCount === 1 ? '' : 's'}
                  </p>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </DashboardCard>
  )
}
