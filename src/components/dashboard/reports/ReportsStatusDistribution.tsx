import { DashboardSectionHeader } from '@/components/dashboard/shared/DashboardSectionHeader'

function StatusBar({
  label,
  count,
  total,
  dotClass,
}: {
  label: string
  count: number
  total: number
  dotClass: string
}) {
  const pct = total > 0 ? Math.round((count / total) * 100) : 0

  return (
    <div className="min-w-0">
      <div className="mb-2 flex items-center justify-between gap-2 sm:hidden">
        <div className="flex min-w-0 items-center gap-2">
          <span className={`h-2 w-2 shrink-0 rounded-full ${dotClass}`} />
          <span className="truncate text-xs font-medium text-on-surface-variant">{label}</span>
        </div>
        <span className="shrink-0 text-xs font-bold tabular-nums text-on-surface">
          {count} · {pct}%
        </span>
      </div>
      <div className="h-2.5 overflow-hidden rounded-full bg-surface-container-high sm:hidden">
        <div
          className={`h-full rounded-full transition-all ${dotClass}`}
          style={{ width: `${pct}%` }}
        />
      </div>

      <div className="hidden min-w-0 items-center gap-2 sm:flex sm:gap-3">
        <span className={`h-2 w-2 shrink-0 rounded-full ${dotClass}`} />
        <span className="w-24 shrink-0 truncate text-xs font-medium text-on-surface-variant md:w-28">
          {label}
        </span>
        <div className="h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-surface-container-high">
          <div
            className={`h-full rounded-full transition-all ${dotClass}`}
            style={{ width: `${pct}%` }}
          />
        </div>
        <span className="w-7 shrink-0 text-right text-sm font-bold tabular-nums text-on-surface sm:w-8">
          {count}
        </span>
        <span className="w-8 shrink-0 text-right text-[11px] text-outline sm:w-9">{pct}%</span>
      </div>
    </div>
  )
}

export function ReportsStatusDistribution({
  totalRequests,
  pendingCount,
  contactedCount,
  scheduledCount,
  doneCount,
  cancelledCount,
  includeLate,
  lateCount = 0,
}: {
  totalRequests: number
  pendingCount: number
  contactedCount: number
  scheduledCount: number
  doneCount: number
  cancelledCount: number
  includeLate?: boolean
  lateCount?: number
}) {
  return (
    <section className="flex min-w-0 flex-col rounded-3xl bg-surface-container-lowest p-4 shadow-ambient sm:p-6">
      <DashboardSectionHeader
        title="Status das solicitações"
        sub={`${totalRequests} solicitações no total`}
      />
      <div className="flex flex-col gap-4 sm:gap-3.5">
        <StatusBar label="Pendente" count={pendingCount} total={totalRequests} dotClass="bg-error" />
        <StatusBar
          label="Contatado"
          count={contactedCount}
          total={totalRequests}
          dotClass="bg-tertiary"
        />
        <StatusBar
          label="Agendado"
          count={scheduledCount}
          total={totalRequests}
          dotClass="bg-primary"
        />
        <StatusBar label="Concluído" count={doneCount} total={totalRequests} dotClass="bg-secondary" />
        <StatusBar
          label="Cancelado"
          count={cancelledCount}
          total={totalRequests}
          dotClass="bg-outline"
        />
        {includeLate && lateCount > 0 && (
          <StatusBar
            label="Não compareceu"
            count={lateCount}
            total={totalRequests}
            dotClass="bg-rose-500"
          />
        )}
      </div>
    </section>
  )
}
