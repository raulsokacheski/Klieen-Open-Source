import Link from 'next/link'
import { redirect } from 'next/navigation'
import { BarChart2, CalendarClock, Download } from 'lucide-react'

import { getOverdueRecallCount } from '@/lib/actions/consultation-recalls'
import { loadReportContext } from '@/lib/reports/report-context'
import {
  REPORT_COMPARE_LABELS,
  activeDimensionFilterCount,
  rangeLabel,
  reportFiltersToQuery,
  type ReportSearchParams,
} from '@/lib/reports/report-filters'
import { loadReportData } from '@/lib/reports/report-queries'
import { DashboardPageContainer } from '@/components/dashboard/DashboardPageContainer'
import {
  DashboardPageHeader,
  DashboardPageHeaderAvatar,
} from '@/components/dashboard/shared/DashboardPageHeader'
import { PlanUpgradeNotice } from '@/components/plans/PlanUpgradeNotice'
import { ReportsFilterBar } from '@/components/dashboard/reports/advanced/ReportsFilterBar'
import { ReportsKpiCards } from '@/components/dashboard/reports/advanced/ReportsKpiCards'
import { ReportsLocationBoard } from '@/components/dashboard/reports/advanced/ReportsLocationBoard'
import { ReportsSection } from '@/components/dashboard/reports/advanced/ReportsSection'
import {
  ReportsConvenioCard,
  ReportsHeatmapCard,
  ReportsPatientsMixCard,
  ReportsPaymentsCard,
  ReportsRankingCard,
  ReportsSourceCard,
  ReportsTopPatientsCard,
} from '@/components/dashboard/reports/advanced/ReportsBreakdowns'
import { ReportsDetailTable } from '@/components/dashboard/reports/advanced/ReportsDetailTable'

export const metadata = { title: 'Relatórios — KLIEEN' }

const COMPARE_SHORT: Record<string, string> = {
  previous: 'período anterior',
  year: 'ano passado',
}

export default async function ReportsPage({
  searchParams,
}: {
  searchParams: Promise<ReportSearchParams>
}) {
  const sp = await searchParams
  const result = await loadReportContext(sp)

  if (!result.ok) {
    if (result.reason === 'no_scope') redirect('/home/register-business')
    if (result.reason === 'module_denied') redirect('/p/dashboard/home')
    return (
      <DashboardPageContainer>
        <PlanUpgradeNotice title="Relatórios operacionais disponíveis no plano Pro" motivo="relatorios" />
      </DashboardPageContainer>
    )
  }

  const { ctx } = result
  const { scope, filters, options, operational, today } = ctx

  const [data, overdueRecallCount] = await Promise.all([
    loadReportData(scope, filters, today),
    ctx.canReturnReminders
      ? getOverdueRecallCount(
          operational.dataScope.professionalId
            ? { professionalId: operational.dataScope.professionalId }
            : undefined,
        )
      : Promise.resolve(0),
  ])

  const compareShort = COMPARE_SHORT[filters.compare] ?? ''
  const compareLabel = data.compareRange
    ? `${REPORT_COMPARE_LABELS[filters.compare].toLowerCase()} (${rangeLabel(data.compareRange)})`
    : null
  const periodLabel = rangeLabel(data.range)
  const query = reportFiltersToQuery(filters).toString()
  const exportHref = `/api/reports/export${query ? `?${query}` : ''}`
  const financeiroHref = `/p/dashboard/financeiro/lancamentos?ym=${encodeURIComponent(filters.from.slice(0, 7))}`
  const dimCount = activeDimensionFilterCount(filters)
  const selectedUnit =
    options.locations.find((loc) => loc.id.toLowerCase() === filters.locationId)?.name ?? null

  return (
    <DashboardPageContainer className="gap-5 sm:gap-6">
      <DashboardPageHeader
        avatar={
          <DashboardPageHeaderAvatar tone="primary" size={56}>
            <BarChart2 className="h-6 w-6" />
          </DashboardPageHeaderAvatar>
        }
        title="Relatórios"
        accent={`${operational.scopeLabel} · ${periodLabel}${selectedUnit ? ` · ${selectedUnit}` : ''}`}
        meta="Pela data da consulta. Cancelar hoje uma consulta de amanhã conta no dia da consulta."
        actions={
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
            <a
              href={exportHref}
              className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary transition-opacity hover:opacity-90 sm:w-auto"
            >
              <Download className="h-4 w-4" />
              Exportar CSV
            </a>
            {ctx.canReturnReminders ? (
              <Link
                href="/p/dashboard/reports/retornos"
                className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-outline-variant/60 bg-surface-container-low px-4 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-container sm:w-auto"
              >
                <CalendarClock className="h-4 w-4" />
                Retornos
                {overdueRecallCount > 0 ? (
                  <span className="rounded-full bg-error px-1.5 text-[10px] font-bold text-on-error">
                    {overdueRecallCount}
                  </span>
                ) : null}
              </Link>
            ) : null}
          </div>
        }
      />

      <ReportsFilterBar
        key={`${filters.preset}-${filters.from}-${filters.to}`}
        filters={filters}
        professionals={options.professionals}
        locations={options.locations}
        services={options.services}
        periodLabel={periodLabel}
        compareLabel={compareLabel}
        unitLabel={selectedUnit}
      />

      {data.summary.total === 0 ? (
        <section className="rounded-3xl bg-surface-container-lowest p-8 text-center shadow-ambient">
          <p className="text-base font-bold text-on-surface">Nenhum agendamento neste período</p>
          <p className="mt-1 text-sm text-on-surface-variant">
            {dimCount > 0
              ? 'Tente remover alguns filtros ou escolher outro período.'
              : 'Escolha outro período acima para ver os números.'}
          </p>
        </section>
      ) : (
        <>
          <ReportsSection
            id="resultado"
            title="Resultado do período"
            hint="Agenda de um lado, pacientes e valores do outro."
          >
            <ReportsKpiCards cur={data.summary} prev={data.prevSummary} compareShortLabel={compareShort} />
          </ReportsSection>

          <ReportsLocationBoard
            locations={options.locations}
            rows={data.byLocation}
            filters={filters}
            showRevenue={scope.showRevenue}
          />

          <ReportsSection id="onde" title="Serviço e horário">
            <div className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-2">
              <ReportsRankingCard
                title="Desempenho por serviço"
                sub="Realizados, faltas e cancelamentos de cada serviço"
                rows={data.byService}
                showRevenue={scope.showRevenue}
                labelHeader="Serviço"
              />
              <ReportsHeatmapCard cells={data.heatmap} />
            </div>

            {ctx.showProfessionalBreakdown && data.byProfessional.length > 0 ? (
              <ReportsRankingCard
                title="Desempenho por profissional"
                sub="Produção de cada profissional no período"
                rows={data.byProfessional}
                showRevenue={scope.showRevenue}
                labelHeader="Profissional"
              />
            ) : null}
          </ReportsSection>

          <ReportsSection id="pacientes" title="Pacientes e pagamento">
            <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2 xl:grid-cols-3">
              <ReportsPatientsMixCard s={data.summary} />
              <ReportsSourceCard rows={data.bySource} />
              <ReportsConvenioCard rows={data.byConvenio} convenioDone={data.summary.convenioDone} />
            </div>

            <div className={`grid min-w-0 grid-cols-1 gap-4 ${scope.showRevenue ? 'xl:grid-cols-2' : ''}`}>
              {scope.showRevenue ? (
                <ReportsPaymentsCard rows={data.payments} s={data.summary} financeiroHref={financeiroHref} />
              ) : null}
              <ReportsTopPatientsCard rows={data.topPatients} showRevenue={scope.showRevenue} />
            </div>
          </ReportsSection>

          <ReportsSection
            id="lista"
            title="Agenda do período"
            hint="A mesma data da consulta dos números acima, do mais recente ao mais antigo."
          >
            <ReportsDetailTable
              key={query}
              rows={data.details}
              totalCount={data.summary.total}
              truncated={data.detailsTruncated}
              showRevenue={scope.showRevenue}
              exportHref={exportHref}
            />
          </ReportsSection>

          <p className="px-1 text-[11px] leading-relaxed text-outline">
            Comparecimento = realizados ÷ (realizados + faltas). Paciente novo = primeira consulta agendada, realizada
            ou com falta dentro do período. Faturamento vem das cobranças registradas no fechamento.
          </p>
        </>
      )}
    </DashboardPageContainer>
  )
}
