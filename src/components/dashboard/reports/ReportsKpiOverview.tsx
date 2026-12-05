import {
  CalendarDays,
  CheckCircle,
  Clock,
  Layers,
  TrendingUp,
  Users,
} from 'lucide-react'
import { KpiCompactCard } from '@/components/dashboard/shared/KpiCompactCard'
import { KpiHeroCard } from '@/components/dashboard/shared/KpiHeroCard'
import type { ReportsStats } from '@/lib/dashboard/reports-stats'

export function ReportsKpiOverview({ stats }: { stats: ReportsStats }) {
  const convertedFromRequests = stats.scheduledCount + stats.doneCount

  return (
    <section className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-12">
      <div className="min-w-0 lg:col-span-5">
        <KpiHeroCard
          kicker="Funil do mês"
          label="Aproveitamento"
          value={`${stats.conversionPct}%`}
          sub={
            stats.totalRequests > 0
              ? `${convertedFromRequests} de ${stats.totalRequests} solicitações viraram agenda`
              : 'Sem solicitações no mês ainda.'
          }
          icon={Layers}
          footer={
            stats.totalRequests > 0 && (
              <div className="mt-1">
                <div className="h-2 overflow-hidden rounded-full bg-surface-container-high">
                  <div
                    className="h-full rounded-full bg-primary transition-all"
                    style={{ width: `${stats.conversionPct}%` }}
                  />
                </div>
                <div className="mt-1.5 flex items-center justify-between text-[10px] text-outline">
                  <span>0%</span>
                  <span>100%</span>
                </div>
              </div>
            )
          }
        />
      </div>

      <div className="grid min-w-0 grid-cols-2 gap-2 sm:gap-3 lg:col-span-7 lg:grid-cols-3">
        <KpiCompactCard
          label="Agendados hoje"
          value={stats.todayScheduled}
          icon={CalendarDays}
          tone="primary"
        />
        <KpiCompactCard
          label="Agendados este mês"
          value={stats.monthScheduled}
          icon={TrendingUp}
          tone="primary"
        />
        <KpiCompactCard
          label="Pacientes atendidos"
          value={stats.totalPatients}
          icon={Users}
          tone="secondary"
        />
        <KpiCompactCard
          label="Aguardando retorno"
          value={stats.pendingCount}
          icon={Clock}
          tone="error"
        />
        <div className="col-span-2 min-w-0 lg:col-span-1">
          <KpiCompactCard
            label="Concluídos"
            value={stats.doneCount}
            icon={CheckCircle}
            tone="secondary"
          />
        </div>
      </div>
    </section>
  )
}
