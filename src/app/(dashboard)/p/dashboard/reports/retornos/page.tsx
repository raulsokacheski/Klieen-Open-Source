import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ArrowLeft, CalendarClock } from 'lucide-react'
import {
  getConsultationRecallsReport,
  type ConsultationRecallFilter,
} from '@/lib/actions/consultation-recalls'
import {
  DashboardPageHeader,
  DashboardPageHeaderAvatar,
} from '@/components/dashboard/shared/DashboardPageHeader'
import { DashboardPageContainer } from '@/components/dashboard/DashboardPageContainer'
import { getPDashboardOperationalScope } from '@/lib/dashboard/p-dashboard-operational-scope'
import { getBusinessPlanCapabilities, hasPlanFeature } from '@/lib/plans/resolve-user-plan'
import { PlanUpgradeNotice } from '@/components/plans/PlanUpgradeNotice'
import { ConsultationRecallsReportClient } from '@/app/(b-dashboard)/b/dashboard/reports/retornos/ConsultationRecallsReportClient'

export const metadata = { title: 'Retornos programados — Relatórios' }

const VALID_FILTERS: ConsultationRecallFilter[] = ['overdue', 'upcoming', 'notified', 'completed']

function parseFilter(raw: string | undefined): ConsultationRecallFilter {
  if (raw && VALID_FILTERS.includes(raw as ConsultationRecallFilter)) {
    return raw as ConsultationRecallFilter
  }
  return 'overdue'
}

export default async function ProfessionalConsultationRecallsReportPage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string }>
}) {
  const operational = await getPDashboardOperationalScope()
  if (!operational) redirect('/home/register-business')
  if (operational.scope.isSecretariado) redirect('/p/dashboard/agenda')

  const {
    scope,
    dataScope,
    isIndividualProfessionalView,
    scopeLabel,
    selectedProfessionalName,
  } = operational
  const { businessId } = scope

  const planCaps = await getBusinessPlanCapabilities(businessId)
  if (!hasPlanFeature(planCaps, 'return_reminders') || !hasPlanFeature(planCaps, 'relatorios')) {
    return (
      <DashboardPageContainer className="min-w-0 gap-6 sm:gap-8">
        <PlanUpgradeNotice
          title="Retornos programados disponíveis no plano Pro"
          motivo="relatorios"
        />
      </DashboardPageContainer>
    )
  }

  const params = await searchParams
  const filter = parseFilter(params.filter)
  const data = await getConsultationRecallsReport(
    filter,
    dataScope.professionalId ? { professionalId: dataScope.professionalId } : undefined,
  )

  if ('error' in data) {
    return (
      <DashboardPageContainer className="min-w-0 gap-6 sm:gap-8">
        <p className="rounded-2xl border border-error/35 bg-error/10 px-4 py-3 text-sm text-error">
          {data.error}
        </p>
      </DashboardPageContainer>
    )
  }

  const accentParts: string[] = []
  if (data.overdueCount > 0) {
    accentParts.push(
      `${data.overdueCount} ${data.overdueCount === 1 ? 'retorno vencido' : 'retornos vencidos'}`,
    )
  }
  if (data.upcomingCount > 0) {
    accentParts.push(`${data.upcomingCount} nos próximos 30 dias`)
  }
  const accent = accentParts.length > 0 ? accentParts.join(' · ') : 'Nenhum retorno pendente agora'

  const headerScopeLabel = isIndividualProfessionalView
    ? selectedProfessionalName ?? scope.linkedProf?.professionalName ?? 'Seus atendimentos'
    : scopeLabel

  return (
    <DashboardPageContainer className="min-w-0 gap-6 sm:gap-8">
      <DashboardPageHeader
        avatar={
          <DashboardPageHeaderAvatar tone="primary" size={56}>
            <CalendarClock className="h-6 w-6" />
          </DashboardPageHeaderAvatar>
        }
        title={isIndividualProfessionalView ? 'Seus retornos programados' : 'Retornos programados'}
        accent={accent}
        meta={`${headerScopeLabel} · Pós-consulta`}
        actions={
          <Link
            href="/p/dashboard/reports"
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-outline-variant/35 bg-surface-container px-3 py-2 text-xs font-semibold text-on-surface transition hover:border-primary/40 hover:text-primary"
          >
            <ArrowLeft className="h-4 w-4" />
            Relatórios
          </Link>
        }
      />

      <ConsultationRecallsReportClient
        initialFilter={filter}
        initialRows={data.rows}
        overdueCount={data.overdueCount}
        upcomingCount={data.upcomingCount}
        basePath="/p/dashboard/reports/retornos"
        showProfessionalColumn={!isIndividualProfessionalView}
      />
    </DashboardPageContainer>
  )
}
