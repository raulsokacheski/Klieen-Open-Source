import Link from 'next/link'
import { Suspense } from 'react'
import { ArrowRight, ArrowUpRight, Building2, Check, ClipboardList, CreditCard, MapPin, Star, Users } from 'lucide-react'
import { createAdminClient } from '@/lib/db-client/admin'
import { createClient } from '@/lib/db-client/server'
import { getAccountBusinessContext } from '@/lib/actions/account-context'
import { getCurrentBusinessSubscription } from '@/lib/plans/resolve-user-plan'
import { formatPlanPriceLabel, isCustomPricingPlan, PLAN_CATALOG } from '@/lib/plans/catalog'
import { getPlanMarketingContent, getPublicPlanMarketingContentList } from '@/lib/plans/plan-marketing'
import { isAsaasBillablePlan, isPlanAvailableForCheckout } from '@/lib/billing/asaas/constants'
import { isPlanSlug } from '@/lib/plans/catalog'
import { reconcileStaleAsaasBillingFlags } from '@/lib/billing/asaas/lifecycle'
import { reconcileAsaasBillingWithRemote } from '@/lib/billing/asaas/checkout-guard'
import { applySubscriptionMaintenanceForBusiness } from '@/lib/billing/asaas/subscription-maintenance'
import { applyPromoCouponFreePeriodExpiryIfNeeded } from '@/lib/billing/promo-coupons'
import { expireAsaasPendingCheckoutIfNeeded } from '@/lib/billing/asaas/payment-expiry'
import { PlanCheckoutButton } from '@/components/plans/PlanCheckoutButton'
import { PlanCheckoutErrorBanner } from '@/components/plans/PlanCheckoutErrorBanner'
import { PlanCancelSuccessBanner } from '@/components/plans/PlanCancelSuccessBanner'
import { PlanDowngradeSuccessBanner } from '@/components/plans/PlanDowngradeSuccessBanner'
import { PlanReactivateSuccessBanner } from '@/components/plans/PlanReactivateSuccessBanner'
import { PlanSettingsFlashQueryCleanup } from '@/components/plans/PlanSettingsFlashQueryCleanup'
import {
  shouldShowCancelFlash,
  shouldShowDowngradeRevertedFlash,
  shouldShowDowngradeScheduledFlash,
  shouldShowReactivateFlash,
} from '@/lib/billing/asaas/plan-settings-flash-logic'
import { getBusinessBillingOverview } from '@/lib/billing/asaas/billing-overview'
import { PlanBillingPanel } from '@/components/plans/PlanBillingPanel'
import { PlanSettingsMarketingCard } from '@/components/plans/PlanSettingsMarketingCard'
import type { PlanLimits, PlanSlug } from '@/lib/plans/types'

export const metadata = { title: 'Configurações — Plano' }

type PageProps = {
  searchParams: Promise<{
    error?: string
    cancelled?: string
    until?: string
    plan?: string
    reactivated?: string
    downgrade_scheduled?: string
    downgrade_reverted?: string
    from?: string
    to?: string
  }>
}

type BusinessPlan = {
  businessId: string
  businessName: string
  businessLocation: string | null
  planSlug: PlanSlug
  storedPlanSlug: PlanSlug
  planName: string
  priceCents: number
  tagline: string
  limits: PlanLimits
  expiresAt: string | null
  isExpired: boolean
  asaasSubscriptionId: string | null
  billingCancelledAt: string | null
  scheduledPlanSlug: PlanSlug | null
}

function formatExpiry(expiresAt: string): string {
  return new Date(expiresAt).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  })
}

function formatLimit(value: number | null): string {
  return value === null ? '∞' : String(value)
}

function PlanPrice({ slug, priceCents }: { slug: PlanSlug; priceCents: number }) {
  return (
    <span className="shrink-0 text-right text-lg font-bold leading-none text-primary">
      {formatPlanPriceLabel(slug, priceCents)}
      {!isCustomPricingPlan(slug) ? (
        <span className="ml-0.5 text-xs font-normal text-outline">/mês</span>
      ) : null}
    </span>
  )
}

function LimitStat({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Users
  label: string
  value: number | null
}) {
  return (
    <div className="flex min-w-0 items-center gap-1.5 rounded-lg border border-outline-variant/30 bg-surface-container-high/40 px-2 py-1.5">
      <Icon className="h-3.5 w-3.5 shrink-0 text-primary/70" aria-hidden />
      <span className="shrink-0 text-sm font-bold leading-none text-on-surface" title={value === null ? 'Ilimitado' : undefined}>
        {formatLimit(value)}
      </span>
      <span
        className="min-w-0 truncate whitespace-nowrap text-[10px] font-medium uppercase leading-tight text-outline [overflow-wrap:normal] [word-break:keep-all]"
        title={label}
      >
        {label}
      </span>
    </div>
  )
}

function PlanBadge({ slug, name }: { slug: PlanSlug; name: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-primary/12 px-2 py-0.5 text-[11px] font-bold text-primary">
      {slug === 'pro' ? <Star className="h-3 w-3 fill-current" /> : null}
      Plano {name}
    </span>
  )
}

function BusinessPlanCard({
  bp,
  showCheckout,
  checkoutPlanSlug,
  discountPercent,
  billingOverview,
}: {
  bp: BusinessPlan
  showCheckout?: boolean
  checkoutPlanSlug?: PlanSlug
  discountPercent?: number
  billingOverview: Awaited<ReturnType<typeof getBusinessBillingOverview>>
}) {
  const canCancel =
    bp.storedPlanSlug !== 'gratis' &&
    isAsaasBillablePlan(bp.storedPlanSlug) &&
    !bp.billingCancelledAt &&
    !bp.scheduledPlanSlug &&
    Boolean(bp.asaasSubscriptionId)

  if (!billingOverview) return null

  return (
    <div
      className={[
        'rounded-xl border p-4 transition-colors',
        bp.isExpired
          ? 'border-error/25 bg-error-container/10'
          : 'border-outline-variant/40 bg-surface-container-low/40',
      ].join(' ')}
    >
      {/* Topo: negócio + preço */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface-container-high text-on-surface-variant">
            <Building2 className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-on-surface">{bp.businessName}</p>
            {bp.businessLocation ? (
              <p className="truncate text-xs text-outline">{bp.businessLocation}</p>
            ) : null}
          </div>
        </div>
        <PlanPrice slug={bp.planSlug} priceCents={bp.priceCents} />
      </div>

      {/* Badges de plano e status */}
      <div className="mt-3 flex flex-wrap items-center gap-1.5">
        <PlanBadge slug={bp.planSlug} name={bp.planName} />
        {bp.isExpired ? (
          <span className="rounded-full border border-error/30 bg-error-container/20 px-2 py-0.5 text-[11px] font-bold text-error">
            Expirado
          </span>
        ) : bp.billingCancelledAt && bp.storedPlanSlug !== 'gratis' ? (
          <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-bold text-amber-800 dark:text-amber-300">
            Cancelamento agendado
          </span>
        ) : bp.scheduledPlanSlug && bp.storedPlanSlug !== 'gratis' ? (
          <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[11px] font-bold text-amber-800 dark:text-amber-300">
            Downgrade agendado
          </span>
        ) : (
          <span className="rounded-full border border-green-200 bg-green-100 px-2 py-0.5 text-[11px] font-bold text-green-700 dark:border-green-700 dark:bg-green-900/30 dark:text-green-400">
            Ativo
          </span>
        )}
      </div>

      {/* Limites do plano */}
      <div className="mt-3 grid grid-cols-3 gap-2">
        <LimitStat icon={Users} label="Profissionais" value={bp.limits.max_professionals} />
        <LimitStat icon={ClipboardList} label="Secretariado" value={bp.limits.max_secretaries} />
        <LimitStat icon={MapPin} label="Unidades" value={bp.limits.max_locations} />
      </div>

      <PlanBillingPanel
        overview={billingOverview}
        businessId={bp.businessId}
        planName={bp.planName}
        canCancel={canCancel}
      />

      {/* Rodapé: tagline + validade + ação */}
      <div className="mt-3 flex flex-col gap-3 border-t border-outline-variant/30 pt-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-xs leading-relaxed text-on-surface-variant">{bp.tagline}</p>
          {bp.expiresAt && !bp.isExpired ? (
            <p className="mt-1 text-[11px] text-outline">
              {bp.scheduledPlanSlug
                ? `Plano ${bp.planName} até ${formatExpiry(bp.expiresAt)} — depois passa para ${PLAN_CATALOG[bp.scheduledPlanSlug].name}`
                : bp.billingCancelledAt
                  ? `Acesso ${bp.storedPlanSlug === bp.planSlug ? 'ao plano pago' : ''} até ${formatExpiry(bp.expiresAt)} — depois volta ao Grátis`
                  : `Válido até ${formatExpiry(bp.expiresAt)}`}
            </p>
          ) : bp.isExpired ? (
            <p className="mt-1 text-[11px] font-medium text-error">
              Período promocional encerrado — renove para continuar no plano pago.
            </p>
          ) : null}
        </div>
        <div className="flex shrink-0 flex-col items-stretch gap-2 sm:items-end">
          {showCheckout && checkoutPlanSlug && isAsaasBillablePlan(checkoutPlanSlug) ? (
            <PlanCheckoutButton
              businessId={bp.businessId}
              planSlug={checkoutPlanSlug}
              discountPercent={discountPercent}
            />
          ) : null}
          <Link
            href={`/planos?businessId=${bp.businessId}`}
            className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-primary/30 bg-primary/5 px-3 py-2 text-xs font-bold text-primary transition hover:bg-primary/10"
          >
            Comparar planos
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </div>
  )
}

export default async function PlanoSettingsPage({ searchParams }: PageProps) {
  const {
    error: checkoutError,
    cancelled,
    until: cancelledUntil,
    plan,
    reactivated,
    downgrade_scheduled: downgradeScheduled,
    downgrade_reverted: downgradeReverted,
    from: downgradeFrom,
    to: downgradeTo,
  } = await searchParams
  const accountCtx = await getAccountBusinessContext()
  const admin = createAdminClient()
  for (const b of accountCtx.ownedBusinesses) {
    await reconcileAsaasBillingWithRemote(b.id)
    await applySubscriptionMaintenanceForBusiness(b.id)
    await applyPromoCouponFreePeriodExpiryIfNeeded(b.id)
    await expireAsaasPendingCheckoutIfNeeded(b.id)
    await reconcileStaleAsaasBillingFlags(b.id)
  }
  const marketingList = getPublicPlanMarketingContentList()
  const taglineBySlug = new Map(
    (Object.keys(PLAN_CATALOG) as PlanSlug[]).map((slug) => [
      slug,
      getPlanMarketingContent(slug).tagline,
    ]),
  )
  const limitsBySlug = new Map(
    (Object.keys(PLAN_CATALOG) as PlanSlug[]).map((slug) => [slug, PLAN_CATALOG[slug].limits]),
  )

  const ownedBusinesses = accountCtx.ownedBusinesses
type BusinessPlanEntry = {
  bp: BusinessPlan
  billingOverview: NonNullable<Awaited<ReturnType<typeof getBusinessBillingOverview>>>
}

  const businessPlanEntries: BusinessPlanEntry[] = (
    await Promise.all(
      ownedBusinesses.map(async (b): Promise<BusinessPlanEntry | null> => {
        const [sub, billingRow, billingOverview] = await Promise.all([
          getCurrentBusinessSubscription(b.id),
          admin
            .from('business_subscriptions')
            .select(
              `
              asaas_subscription_id,
              asaas_billing_cancelled_at,
              scheduled_plan_slug,
              plan:subscription_plans ( slug )
            `,
            )
            .eq('business_id', b.id)
            .maybeSingle(),
          getBusinessBillingOverview(b.id),
        ])
        if (!sub || !billingOverview) return null
        const caps = sub.capabilities
        const storedPlanSlug = sub.storedPlanSlug
        const location = [b.city, b.state].filter(Boolean).join(', ') || null
        return {
          bp: {
            businessId: b.id,
            businessName: b.name,
            businessLocation: location,
            planSlug: caps.slug,
            storedPlanSlug,
            planName: sub.storedPlanName,
            priceCents: caps.priceCents,
            tagline: taglineBySlug.get(storedPlanSlug) ?? caps.description,
            limits: limitsBySlug.get(storedPlanSlug) ?? {
              max_professionals: null,
              max_locations: null,
              max_secretaries: null,
            },
            expiresAt: caps.expiresAt,
            isExpired: caps.isExpired,
            asaasSubscriptionId: billingRow.data?.asaas_subscription_id ?? null,
            billingCancelledAt: billingRow.data?.asaas_billing_cancelled_at ?? null,
            scheduledPlanSlug:
              billingRow.data?.scheduled_plan_slug &&
              isPlanSlug(billingRow.data.scheduled_plan_slug)
                ? billingRow.data.scheduled_plan_slug
                : null,
          },
          billingOverview,
        }
      }),
    )
  ).filter((p): p is BusinessPlanEntry => p !== null)

  const businessPlans = businessPlanEntries.map((entry) => entry.bp)

  const primaryBusinessId = businessPlans[0]?.businessId
  const checkoutBusinessId =
    accountCtx.currentBusinessId &&
    accountCtx.ownedBusinesses.some((b) => b.id === accountCtx.currentBusinessId)
      ? accountCtx.currentBusinessId
      : (primaryBusinessId ?? null)
  const checkoutBusinessName =
    businessPlans.find((bp) => bp.businessId === checkoutBusinessId)?.businessName ?? null
  const currentPlanForCheckout = businessPlans.find(
    (bp) => bp.businessId === checkoutBusinessId,
  )?.planSlug

  const flashBusinesses = businessPlans.map((bp) => ({
    storedPlanSlug: bp.storedPlanSlug,
    planName: bp.planName,
    billingCancelledAt: bp.billingCancelledAt,
    scheduledPlanSlug: bp.scheduledPlanSlug,
  }))

  const showReactivateFlash =
    reactivated === '1' && shouldShowReactivateFlash(plan, flashBusinesses)
  const showCancelFlash =
    cancelled === '1' &&
    cancelledUntil &&
    shouldShowCancelFlash(plan, flashBusinesses)
  const showDowngradeScheduledFlash =
    downgradeScheduled === '1' &&
    cancelledUntil &&
    shouldShowDowngradeScheduledFlash(downgradeFrom, downgradeTo, flashBusinesses)
  const showDowngradeRevertedFlash =
    downgradeReverted === '1' && shouldShowDowngradeRevertedFlash(plan, flashBusinesses)

  const keepFlashParams =
    showReactivateFlash ||
    showCancelFlash ||
    showDowngradeScheduledFlash ||
    showDowngradeRevertedFlash

  return (
    <div className="space-y-4 sm:space-y-6">
      <Suspense fallback={null}>
        <PlanSettingsFlashQueryCleanup keepFlashParams={keepFlashParams} />
      </Suspense>
      {checkoutError ? <PlanCheckoutErrorBanner error={checkoutError} /> : null}
      {showCancelFlash && cancelledUntil && plan ? (
        <PlanCancelSuccessBanner planName={plan} accessUntil={cancelledUntil} />
      ) : null}
      {showReactivateFlash && plan ? (
        <PlanReactivateSuccessBanner planName={plan} />
      ) : null}
      {showDowngradeScheduledFlash && cancelledUntil && downgradeFrom && downgradeTo ? (
        <PlanDowngradeSuccessBanner
          currentPlanName={downgradeFrom}
          targetPlanName={downgradeTo}
          accessUntil={cancelledUntil}
        />
      ) : null}
      {showDowngradeRevertedFlash && plan ? (
        <div
          role="status"
          className="rounded-xl border border-primary/25 bg-primary/5 px-4 py-3 text-sm text-on-surface"
        >
          <p className="font-semibold">Downgrade cancelado</p>
          <p className="mt-1 text-on-surface-variant">
            A assinatura do plano <span className="font-medium text-on-surface">{plan}</span> foi
            mantida.
          </p>
        </div>
      ) : null}
      {/* ── Card: planos por negócio ── */}
      <section className="overflow-hidden rounded-2xl bg-surface-container-lowest shadow-ambient">
        <div className="flex items-center gap-3 px-4 pt-4 sm:px-6 sm:pt-6">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary-fixed/20 text-primary">
            <CreditCard className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h2 className="text-base font-bold text-on-surface">Plano &amp; Faturamento</h2>
            <p className="text-xs text-on-surface-variant">
              Cada negócio tem assinatura própria. Veja e altere o plano de cada um.
            </p>
          </div>
        </div>

        <div className="mt-4 border-t border-outline-variant/30 p-4 sm:p-6">
          {businessPlans.length === 0 ? (
            <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-outline-variant/50 bg-surface-container-low/30 px-4 py-10 text-center">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-surface-container-high text-on-surface-variant">
                <Building2 className="h-5 w-5" />
              </span>
              <div>
                <p className="text-sm font-semibold text-on-surface">Nenhum negócio próprio ainda</p>
                <p className="mt-1 text-xs text-on-surface-variant">
                  Crie um negócio para gerenciar planos e faturamento por aqui.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              {businessPlanEntries.map(({ bp, billingOverview }) => (
                <BusinessPlanCard
                  key={bp.businessId}
                  bp={bp}
                  billingOverview={billingOverview}
                  showCheckout={bp.storedPlanSlug === 'gratis' || bp.isExpired}
                  checkoutPlanSlug={
                    bp.isExpired && isPlanAvailableForCheckout(bp.storedPlanSlug)
                      ? bp.storedPlanSlug
                      : 'pro'
                  }
                />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ── Card: conheça os planos ── */}
      <section className="overflow-hidden rounded-2xl bg-surface-container-lowest shadow-ambient">
        <div className="flex flex-col gap-2 px-4 pt-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 sm:pt-6">
          <div className="min-w-0">
            <h2 className="text-base font-bold text-on-surface">Conheça os planos</h2>
            <p className="text-xs text-on-surface-variant">
              Resumo rápido de cada plano. Veja a comparação completa para entender melhor.
            </p>
          </div>
          <Link
            href={checkoutBusinessId ? `/planos?businessId=${checkoutBusinessId}` : '/planos'}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl gradient-primary px-3.5 py-2 text-xs font-bold text-on-primary transition hover:brightness-105"
          >
            Ver todos os planos
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 border-t border-outline-variant/30 px-4 py-4 sm:grid-cols-2 sm:px-6 lg:grid-cols-3">
          {checkoutBusinessName ? (
            <p className="col-span-full text-xs text-on-surface-variant">
              Assinatura para{' '}
              <span className="font-semibold text-on-surface">{checkoutBusinessName}</span>
              {' · '}
              <Link
                href={`/planos?businessId=${checkoutBusinessId}`}
                className="cursor-pointer font-semibold text-primary hover:underline"
              >
                Trocar negócio
              </Link>
            </p>
          ) : null}
          {marketingList.map((plan) => (
            <PlanSettingsMarketingCard
              key={plan.slug}
              plan={plan}
              isCurrent={plan.slug === currentPlanForCheckout}
              checkoutBusinessId={checkoutBusinessId}
            />
          ))}
        </div>
      </section>
    </div>
  )
}
