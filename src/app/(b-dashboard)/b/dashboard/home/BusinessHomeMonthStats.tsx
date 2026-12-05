import Link from 'next/link'
import { ArrowRight, CalendarCheck, CheckCircle2, Layers, Users } from 'lucide-react'
import { DashboardSectionHeader } from '@/components/dashboard/shared/DashboardSectionHeader'
import { KpiCompactCard } from '@/components/dashboard/shared/KpiCompactCard'

export function BusinessHomeMonthStats({
  appointments,
  uniquePatients,
  conversionPct,
  done,
  totalRequests,
}: {
  appointments: number
  uniquePatients: number
  conversionPct: number
  done: number
  totalRequests: number
}) {
  return (
    <section>
      <DashboardSectionHeader
        title="Este mês"
        sub="Resumo das solicitações e atendimentos do mês atual."
        action={
          <Link
            href="/b/dashboard/reports"
            className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-primary hover:underline"
          >
            Abrir relatórios
            <ArrowRight className="h-3 w-3" />
          </Link>
        }
      />
      <div className="grid min-w-0 grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4">
        <KpiCompactCard
          icon={CalendarCheck}
          label="Agendamentos"
          value={appointments}
          tone="primary"
        />
        <KpiCompactCard
          icon={Users}
          label="Pacientes atendidos"
          value={uniquePatients}
          tone="secondary"
        />
        <KpiCompactCard
          icon={Layers}
          label="Aproveitamento"
          value={`${conversionPct}%`}
          sub={
            totalRequests > 0
              ? `${appointments} de ${totalRequests} solicitações viraram agenda`
              : undefined
          }
          tone="tertiary"
        />
        <KpiCompactCard
          icon={CheckCircle2}
          label="Concluídos"
          value={done}
          tone="secondary"
        />
      </div>
    </section>
  )
}
