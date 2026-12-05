import Link from 'next/link'
import { redirect } from 'next/navigation'
import { ArrowLeft, ArrowRight, Wallet } from 'lucide-react'
import { createClient } from '@/lib/db-client/server'
import { getBookingRequestsInDateRange } from '@/lib/actions/booking-request'
import { getPDashboardOperationalScope } from '@/lib/dashboard/p-dashboard-operational-scope'
import {
  redirectIfNoPDashboardScope,
  redirectIfSecretariadoModuleDenied,
} from '@/lib/dashboard/p-dashboard-route-guards'
import { getBillingMonthSummary } from '@/lib/actions/billing-analytics'
import { monthYmLabel } from '@/lib/dashboard/billing-display'
import { LancamentosBillingTable } from '@/components/finance/LancamentosBillingTable'
import { BillingKpiOverview } from '@/components/dashboard/billing/BillingKpiOverview'
import { BillingPaymentMethodsCard } from '@/components/dashboard/billing/BillingPaymentMethodsCard'
import { DashboardPageContainer } from '@/components/dashboard/DashboardPageContainer'
import {
  DashboardPageHeader,
  DashboardPageHeaderAvatar,
} from '@/components/dashboard/shared/DashboardPageHeader'
import { DashboardSectionHeader } from '@/components/dashboard/shared/DashboardSectionHeader'
import { getBusinessPlanCapabilities } from '@/lib/plans/resolve-user-plan'
import { PlanUpgradeNotice } from '@/components/plans/PlanUpgradeNotice'

export const metadata = { title: 'Financeiro — Lançamentos — KLIEEN' }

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

export default async function LancamentosFinanceirosPage({ searchParams }: Props) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const operational = await getPDashboardOperationalScope()
  redirectIfNoPDashboardScope(operational?.scope ?? null)
  redirectIfSecretariadoModuleDenied(operational!.scope, 'p_financeiro')

  const { scope, dataScope, isIndividualProfessionalView, scopeLabel } = operational!
  const { businessId } = scope

  const planCaps = await getBusinessPlanCapabilities(businessId)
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
  const [rows, summary] = await Promise.all([
    getBookingRequestsInDateRange({
      businessId,
      professionalId: dataScope.professionalId,
      professionalIds: dataScope.professionalIds,
      locationIds: dataScope.locationIds,
      dateFrom,
      dateTo,
      statuses: ['done'],
      listProfile: 'billing',
    }),
    getBillingMonthSummary({
      professionalId: dataScope.professionalId,
      professionalIds: dataScope.professionalIds,
      locationIds: dataScope.locationIds,
      monthYm: ym,
    }),
  ])

  const financeiroScopeLabel = isIndividualProfessionalView ? 'Seus lançamentos' : scopeLabel

  return (
    <DashboardPageContainer className="gap-6 sm:gap-8">
      <DashboardPageHeader
        avatar={
          <DashboardPageHeaderAvatar tone="primary" size={56}>
            <Wallet className="h-6 w-6" />
          </DashboardPageHeaderAvatar>
        }
        title="Financeiro"
        accent={financeiroScopeLabel}
        meta={`${monthYmLabel(ym)} · receita, pagamentos e lançamentos`}
        actions={
          <Link
            href="/p/dashboard/reports"
            className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-outline-variant/60 bg-surface-container-low px-4 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-container sm:w-auto"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" />
            Relatórios
            <ArrowRight className="h-3.5 w-3.5 shrink-0" />
          </Link>
        }
      />

      <BillingKpiOverview
        summary={summary}
        sectionTitle="Resumo do período"
        sectionSub={
          isIndividualProfessionalView
            ? 'Suas consultas concluídas no mês — edite cada lançamento na tabela.'
            : 'Consultas concluídas da equipe assistida no mês.'
        }
      />

      <BillingPaymentMethodsCard summary={summary} />

      <section id="lancamentos" className="scroll-mt-24">
        <DashboardSectionHeader
          title="Lista do período"
          sub="Filtre pelo mês; use editar para ajustar valor ou forma de pagamento."
        />
        <LancamentosBillingTable
          rows={rows}
          ym={ym}
          basePath="/p/dashboard/financeiro/lancamentos"
        />
      </section>
    </DashboardPageContainer>
  )
}
