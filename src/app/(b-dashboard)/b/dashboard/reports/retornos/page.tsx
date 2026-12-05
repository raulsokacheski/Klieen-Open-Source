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
import { getBDashboardOwnerBusiness } from '@/lib/secretariado/b-dashboard-page'
import { getCachedBusinessPlanSnapshot } from '@/lib/plans/cached-dashboard-plan'
import { snapshotHasFeature } from '@/lib/plans/dashboard-plan'
import { PlanUpgradeNotice } from '@/components/plans/PlanUpgradeNotice'
import { ConsultationRecallsReportClient } from './ConsultationRecallsReportClient'

export const metadata = { title: 'Retornos programados — Relatórios' }

const VALID_FILTERS: ConsultationRecallFilter[] = ['overdue', 'upcoming', 'notified', 'completed']

function parseFilter(raw: string | undefined): ConsultationRecallFilter {
  if (raw && VALID_FILTERS.includes(raw as ConsultationRecallFilter)) {
    return raw as ConsultationRecallFilter
  }
  return 'overdue'
}

export default async function ConsultationRecallsReportPage({
  searchParams,
}: {
  searchParams: Promise<{ filter?: string }>
}) {
  const business = await getBDashboardOwnerBusiness()
  if (!business) redirect('/home/register-business')

  const planCaps = await getCachedBusinessPlanSnapshot(business.id)
  if (
    !snapshotHasFeature(planCaps.features, 'return_reminders') ||
    !snapshotHasFeature(planCaps.features, 'relatorios')
  ) {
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
  const data = await getConsultationRecallsReport(filter)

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
    accentParts.push(
      `${data.upcomingCount} ${data.upcomingCount === 1 ? 'nos próximos 30 dias' : 'nos próximos 30 dias'}`,
    )
  }
  const accent = accentParts.length > 0 ? accentParts.join(' · ') : 'Nenhum retorno pendente agora'

  return (
    <DashboardPageContainer className="min-w-0 gap-6 sm:gap-8">
      <DashboardPageHeader
        avatar={
          <DashboardPageHeaderAvatar tone="primary" size={56}>
            <CalendarClock className="h-6 w-6" />
          </DashboardPageHeaderAvatar>
        }
        title="Retornos programados"
        accent={accent}
        meta={`${business.name} · Pós-consulta`}
        actions={
          <Link
            href="/b/dashboard/reports"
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
      />
    </DashboardPageContainer>
  )
}
