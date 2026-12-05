import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ArrowRight, BarChart2, CalendarClock, LayoutDashboard } from 'lucide-react'
import { getBusinessReportsData } from '@/lib/actions/business-reports'
import { ReportsKpiOverview } from '@/components/dashboard/reports/ReportsKpiOverview'
import { ReportsStatusDistribution } from '@/components/dashboard/reports/ReportsStatusDistribution'
import { ReportsRecentList } from '@/components/dashboard/reports/ReportsRecentList'
import { ReportsCancelledAlert } from '@/components/dashboard/reports/ReportsCancelledAlert'
import {
  DashboardPageHeader,
  DashboardPageHeaderAvatar,
} from '@/components/dashboard/shared/DashboardPageHeader'
import { BusinessReportsProfessionals } from './BusinessReportsProfessionals'
import { ReportsConvenioUsageSection } from '@/components/dashboard/reports/ReportsConvenioUsage'
import { BillingReportsTeaser } from '@/components/dashboard/billing/BillingReportsTeaser'
import { BillingScopeBreakdownCard } from '@/components/dashboard/billing/BillingScopeBreakdownCard'
import { DashboardSectionHeader } from '@/components/dashboard/shared/DashboardSectionHeader'
import { getCachedBusinessPlanSnapshot } from '@/lib/plans/cached-dashboard-plan'
import { PlanUpgradeNotice } from '@/components/plans/PlanUpgradeNotice'

export const metadata = { title: 'Relatórios — Painel de Configurações' }

function buildAccent({
  todayScheduled,
  pendingCount,
}: {
  todayScheduled: number
  pendingCount: number
}) {
  const parts: string[] = []
  if (todayScheduled > 0) {
    parts.push(
      `${todayScheduled} ${todayScheduled === 1 ? 'consulta hoje' : 'consultas hoje'}`,
    )
  } else {
    parts.push('Sem consultas hoje')
  }
  if (pendingCount > 0) {
    parts.push(`${pendingCount} aguardando retorno`)
  }
  return parts.join(' · ')
}

export default async function BusinessReportsPage() {
  const data = await getBusinessReportsData()
  if (!data) redirect('/home/register-business')

  const { business, stats, professionalsByVolume, convenioUsage, convenioByProfessional, billingMonth, billingBreakdowns } = data

  const planCaps = await getCachedBusinessPlanSnapshot(business.id)
  if (!planCaps.features.relatorios) {
    return (
      <div className="mx-auto flex w-full min-w-0 max-w-7xl flex-col gap-6 px-4 py-8">
        <PlanUpgradeNotice title="Relatórios operacionais disponíveis no plano Pro" motivo="relatorios" />
      </div>
    )
  }

  const financeiroHref = `/b/dashboard/financeiro?ym=${encodeURIComponent(billingMonth.monthYm)}`
  const accent = buildAccent({
    todayScheduled: stats.todayScheduled,
    pendingCount: stats.pendingCount,
  })
  const currentMonthLabel = new Intl.DateTimeFormat('pt-BR', {
    month: 'long',
    year: 'numeric',
  }).format(new Date())

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-7xl flex-col gap-6 sm:gap-8">
      <DashboardPageHeader
        avatar={
          <DashboardPageHeaderAvatar tone="primary" size={56}>
            <BarChart2 className="h-6 w-6" />
          </DashboardPageHeaderAvatar>
        }
        title="Como a clínica está andando"
        accent={accent}
        meta={`${business.name} · ${currentMonthLabel}`}
        actions={
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
            <Link
              href="/b/dashboard/reports/retornos"
              className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-primary/40 bg-primary/8 px-4 text-sm font-semibold text-primary transition-colors hover:bg-primary/12 sm:w-auto"
            >
              <CalendarClock className="h-4 w-4 shrink-0" />
              Retornos programados
            </Link>
            <Link
              href="/b/dashboard/home"
            className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-outline-variant/60 bg-surface-container-low px-4 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-container sm:w-auto"
          >
            <LayoutDashboard className="h-4 w-4 shrink-0" />
            <span className="sm:hidden">Painel do dia</span>
            <span className="hidden sm:inline">Voltar ao painel do dia</span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0" />
          </Link>
          </div>
        }
      />

      {/* Area 1: Visão geral */}
      <ReportsKpiOverview stats={stats} />

      {/* Area 2: Status + recentes */}
      <section className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-8">
          <ReportsStatusDistribution
            totalRequests={stats.totalRequests}
            pendingCount={stats.pendingCount}
            contactedCount={stats.contactedCount}
            scheduledCount={stats.scheduledCount}
            doneCount={stats.doneCount}
            cancelledCount={stats.cancelledCount}
            includeLate
            lateCount={stats.lateCount}
          />
        </div>
        <div className="min-w-0 lg:col-span-4">
          <ReportsRecentList recent={stats.recent} scope="business" />
        </div>
      </section>

      {/* Area 3: Equipe full-width */}
      <BusinessReportsProfessionals professionals={professionalsByVolume} />

      <ReportsConvenioUsageSection
        variant="business"
        stats={convenioUsage}
        byProfessional={convenioByProfessional}
      />

      <section>
        <DashboardSectionHeader
          kicker="Financeiro operacional"
          title="Cobrança por unidade e profissional"
          sub="Resumo do mês — detalhes e lançamentos no financeiro."
          action={
            <Link
              href={financeiroHref}
              className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              Ver financeiro completo
              <ArrowRight className="h-3 w-3" aria-hidden />
            </Link>
          }
        />
        <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2">
          <BillingScopeBreakdownCard
            title="Por unidade"
            sub="Receita e concluídas por local de atendimento."
            rows={billingBreakdowns.byLocation}
            variant="location"
          />
          <BillingScopeBreakdownCard
            title="Por profissional"
            sub="Receita e concluídas por membro da equipe."
            rows={billingBreakdowns.byProfessional}
            variant="professional"
          />
        </div>
      </section>

      <BillingReportsTeaser summary={billingMonth} financeiroHref={financeiroHref} />

      {/* Area 4: Aviso passivo */}
      <ReportsCancelledAlert cancelledCount={stats.cancelledCount} />
    </div>
  )
}
