import {
  CalendarDays,
  CheckCircle,
  Clock,
  Layers,
  TrendingUp,
  Users,
} from 'lucide-react'
import { ReportsStatCard } from './ReportsStatCard'
import type { ReportsStats } from '@/lib/dashboard/reports-stats'

export function ReportsStatsGrid({ stats }: { stats: ReportsStats }) {
  return (
    <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
      <ReportsStatCard
        label="Agendados hoje"
        value={stats.todayScheduled}
        icon={CalendarDays}
        accent="gradient-primary"
      />
      <ReportsStatCard label="Agendados este mês" value={stats.monthScheduled} icon={TrendingUp} accent="bg-secondary" />
      <ReportsStatCard
        label="Pacientes atendidos"
        value={stats.totalPatients}
        icon={Users}
        accent="bg-tertiary"
      />
      <ReportsStatCard label="Aguardando retorno" value={stats.pendingCount} icon={Clock} accent="bg-error" />
      <ReportsStatCard label="Concluídos" value={stats.doneCount} icon={CheckCircle} accent="bg-primary" />
      <ReportsStatCard
        label="Aproveitamento"
        value={`${stats.conversionPct}%`}
        sub={`${stats.scheduledCount + stats.doneCount} de ${stats.totalRequests} solicitações viraram agenda`}
        icon={Layers}
        accent="gradient-primary"
      />
    </div>
  )
}
