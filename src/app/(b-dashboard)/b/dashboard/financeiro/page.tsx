import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ArrowRight, Wallet } from 'lucide-react'
import { createClient } from '@/lib/db-client/server'
import { getBDashboardOwnerBusiness } from '@/lib/secretariado/b-dashboard-page'
import { getBookingRequestsInDateRange } from '@/lib/actions/booking-request'
import { getBillingMonthBreakdowns, getBillingMonthSummary } from '@/lib/actions/billing-analytics'
import { monthYmLabel } from '@/lib/dashboard/billing-display'
import { LancamentosBillingTable } from '@/components/finance/LancamentosBillingTable'
import { BillingKpiOverview } from '@/components/dashboard/billing/BillingKpiOverview'
import { BillingPaymentMethodsCard } from '@/components/dashboard/billing/BillingPaymentMethodsCard'
import { BillingScopeBreakdownCard } from '@/components/dashboard/billing/BillingScopeBreakdownCard'
import { DashboardPageContainer } from '@/components/dashboard/DashboardPageContainer'
import {
  DashboardPageHeader,
  DashboardPageHeaderAvatar,
} from '@/components/dashboard/shared/DashboardPageHeader'
import { DashboardSectionHeader } from '@/components/dashboard/shared/DashboardSectionHeader'
import { getCachedBusinessPlanSnapshot } from '@/lib/plans/cached-dashboard-plan'
import { PlanUpgradeNotice } from '@/components/plans/PlanUpgradeNotice'

export const metadata = { title: 'Financeiro — KLIEEN' }

type Props = { searchParams: Promise<{ ym?: string }> }

function resolveYm(spYm: string | undefined): string {
  const today = new Date()
  const defaultYm = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}`
  return spYm && /^\d{4}-\d{2}$/.test(spYm) ? spYm : defaultYm
}

function ymToDateRange(ym: string): { dateFrom: string; dateTo: string } {
  const [yStr, mStr] = ym.split('-')
  const y = parseInt(yStr, 10)
  const mo = parseInt(mStr, 10)
  const dateFrom = `${y}-${String(mo).padStart(2, '0')}-01`
  const lastDay = new Date(y, mo, 0).getDate()
  const dateTo = `${y}-${String(mo).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`
  return { dateFrom, dateTo }
}

export default async function BusinessFinanceiroPage({ searchParams }: Props) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const business = await getBDashboardOwnerBusiness()
  if (!business) redirect('/home/register-business')

  const planCaps = await getCachedBusinessPlanSnapshot(business.id)
  if (!planCaps.features.financeiro_basico) {
    return (
      <DashboardPageContainer>
        <PlanUpgradeNotice title="Financeiro não disponível no seu plano" motivo="financeiro" />
      </DashboardPageContainer>
    )
  }

  const sp = await searchParams
  const ym = resolveYm(sp.ym)
  const { dateFrom, dateTo } = ymToDateRange(ym)
  const [rows, summary, breakdowns] = await Promise.all([
    getBookingRequestsInDateRange({
      businessId: business.id,
      dateFrom,
      dateTo,
      statuses: ['done'],
      listProfile: 'billing',
    }),
    getBillingMonthSummary({ monthYm: ym }),
    getBillingMonthBreakdowns({ monthYm: ym }),
  ])

  return (
    <DashboardPageContainer className="gap-6 sm:gap-8">
      <DashboardPageHeader
        avatar={
          <DashboardPageHeaderAvatar tone="primary" size={56}>
            <Wallet className="h-6 w-6" />
          </DashboardPageHeaderAvatar>
        }
        title="Financeiro"
        accent={business.name}
        meta={`${monthYmLabel(ym)} · visão do negócio por unidade, profissional e lançamentos`}
        actions={
          <Link
            href="/b/dashboard/home"
            className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-outline-variant/60 bg-surface-container-low px-4 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-container sm:w-auto"
          >
            Voltar ao início
            <ArrowRight className="h-3.5 w-3.5 shrink-0" />
          </Link>
        }
      />

      <BillingKpiOverview
        summary={summary}
        sectionTitle="Resumo do período"
        sectionSub="Valores cobrados nas consultas concluídas. Use os lançamentos abaixo para corrigir ou completar a bilhetagem."
      />

      <section className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="min-w-0 lg:col-span-5">
          <BillingPaymentMethodsCard summary={summary} />
        </div>
        <div className="min-w-0 lg:col-span-7 flex flex-col justify-center rounded-2xl border border-dashed border-outline-variant/45 bg-surface-container-low/50 px-5 py-6 text-sm text-on-surface-variant">
          <p className="font-medium text-on-surface">Operacional, não contábil</p>
          <p className="mt-2 leading-relaxed">
            Este painel registra o que foi cobrado no atendimento. Para notas fiscais, conciliação
            bancária ou DRE, exporte os lançamentos e trate no seu sistema financeiro.
          </p>
        </div>
      </section>

      <section>
        <DashboardSectionHeader
          kicker="Todas as unidades e profissionais"
          title="Atendimentos e cobrança no período"
          sub="Consolidado das consultas concluídas no mês, com receita registrada por unidade e por profissional."
        />
        <div className="grid min-w-0 grid-cols-1 gap-4 lg:grid-cols-2">
          <BillingScopeBreakdownCard
            title="Por unidade"
            sub="Onde o atendimento foi agendado (nome da unidade no agendamento)."
            rows={breakdowns.byLocation}
            variant="location"
          />
          <BillingScopeBreakdownCard
            title="Por profissional"
            sub="Quem realizou o atendimento concluído no período."
            rows={breakdowns.byProfessional}
            variant="professional"
          />
        </div>
      </section>

      <section id="lancamentos" className="scroll-mt-24">
        <DashboardSectionHeader
          title="Lançamentos do período"
          sub="Lista detalhada com unidade, profissional e cobrança — edite quando precisar corrigir."
        />
        <LancamentosBillingTable
          rows={rows}
          ym={ym}
          basePath="/b/dashboard/financeiro"
          showUnit
        />
      </section>
    </DashboardPageContainer>
  )
}
