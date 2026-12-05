import Link from 'next/link'
import {
  ArrowRight,
  Building2,
  ClipboardList,
  Clock,
  Layers,
  Mail,
  MapPin,
  Sparkles,
  Star,
  Users,
  ExternalLink,
  AlertTriangle,
} from 'lucide-react'
import { getAdminPlansOverview, getExpiringBusinessSubscriptions } from '@/lib/actions/admin-plans'
import { AdminFilterChips } from '@/app/(admin)/components/AdminFilterChips'
import { createClient } from '@/lib/db-client/server'
import { getAdminUser, isFullAccess } from '@/lib/admin-auth'
import { redirect } from 'next/navigation'
import {
  formatPlanPriceLabel,
  isCustomPricingPlan,
  PLAN_CATALOG_LIST,
} from '@/lib/plans/catalog'
import { getPlanMarketingContent } from '@/lib/plans/plan-marketing'
import type { PlanSlug } from '@/lib/plans/types'

export const metadata = { title: 'Planos' }

type ExpiringWindow = '7' | '30'

interface Props {
  searchParams: Promise<{ window?: string }>
}

const PT = 'pt-BR' as const

function formatLimit(value: number | null): string {
  return value === null ? '∞' : String(value)
}

function planAccent(slug: PlanSlug): { badge: string; icon: string; ring: string } {
  switch (slug) {
    case 'pro':
      return {
        badge: 'bg-primary/15 text-primary',
        icon: 'bg-primary/10 text-primary',
        ring: 'ring-primary/20',
      }
    case 'apoiador':
      return {
        badge: 'bg-tertiary/15 text-tertiary',
        icon: 'bg-tertiary/10 text-tertiary',
        ring: 'ring-tertiary/20',
      }
    case 'enterprise':
      return {
        badge: 'bg-secondary/15 text-secondary',
        icon: 'bg-secondary/10 text-secondary',
        ring: 'ring-secondary/20',
      }
    case 'basico':
    case 'clinica':
      return {
        badge: 'bg-secondary/15 text-secondary',
        icon: 'bg-secondary/10 text-secondary',
        ring: 'ring-secondary/15',
      }
    default:
      return {
        badge: 'bg-surface-container-highest text-on-surface-variant',
        icon: 'bg-outline/10 text-outline',
        ring: 'ring-outline-variant/30',
      }
  }
}

function plansListPath(window: ExpiringWindow): string {
  return window === '30' ? '/admin/plans' : '/admin/plans?window=7'
}

function formatExpiresAt(iso: string): string {
  return new Date(iso).toLocaleDateString(PT, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

function urgencyStyle(daysLeft: number): { badge: string } {
  if (daysLeft <= 3) {
    return { badge: 'bg-error/15 text-error' }
  }
  if (daysLeft <= 7) {
    return { badge: 'bg-warning/15 text-warning' }
  }
  return { badge: 'bg-tertiary/15 text-tertiary' }
}

export default async function AdminPlansPage({ searchParams }: Props) {
  const params = await searchParams
  const expiringWindow: ExpiringWindow = params.window === '7' ? '7' : '30'
  const expiringDays = expiringWindow === '7' ? 7 : 30
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const admin = await getAdminUser(user.id)
  if (!admin) redirect('/p/dashboard')

  const canAssignPlans = isFullAccess(admin)
  const [overview, expiring] = await Promise.all([
    getAdminPlansOverview(),
    getExpiringBusinessSubscriptions(expiringDays),
  ])

  const statCards = [
    {
      label: 'Negócios cadastrados',
      value: overview.totalBusinesses,
      icon: Building2,
      color: 'text-primary',
      bg: 'bg-primary/10',
    },
    {
      label: 'Em planos pagos',
      value: overview.paidBusinesses,
      icon: Sparkles,
      color: 'text-secondary',
      bg: 'bg-secondary/10',
    },
    {
      label: 'Expiram em 7 dias',
      value: overview.expiringWithin7Days,
      icon: Clock,
      color: overview.expiringWithin7Days > 0 ? 'text-warning' : 'text-outline',
      bg: overview.expiringWithin7Days > 0 ? 'bg-warning/10' : 'bg-outline/10',
    },
    {
      label: 'Expiram em 30 dias',
      value: overview.expiringWithin30Days,
      icon: Clock,
      color: overview.expiringWithin30Days > 0 ? 'text-tertiary' : 'text-outline',
      bg: overview.expiringWithin30Days > 0 ? 'bg-tertiary/10' : 'bg-outline/10',
    },
  ]

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-4 sm:space-y-8 sm:p-6">
      {/* Header */}
      <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl gradient-primary">
            <Layers className="h-5 w-5 text-on-primary" />
          </div>
          <div className="min-w-0">
            <h1 className="text-xl font-bold text-on-surface sm:text-2xl">Planos de assinatura</h1>
            <p className="mt-0.5 text-sm text-outline">
              Catálogo KLIEEN, distribuição por negócio e validades ativas
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/planos"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-outline-variant/30 bg-surface-container-low px-3 py-2 text-xs font-semibold text-on-surface-variant transition-colors hover:bg-surface-container-highest/50 dark:bg-surface-container"
          >
            Página pública
            <ExternalLink className="h-3.5 w-3.5 shrink-0" />
          </Link>
          {canAssignPlans ? (
            <Link
              href="/admin/contas"
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-xs font-semibold text-on-primary transition-opacity hover:opacity-90"
            >
              Atribuir planos
              <ArrowRight className="h-3.5 w-3.5 shrink-0" />
            </Link>
          ) : null}
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {statCards.map(({ label, value, icon: Icon, color, bg }) => (
          <div
            key={label}
            className="flex min-h-[5.5rem] flex-col gap-2 rounded-2xl bg-surface-container-low p-4 dark:bg-surface-container sm:min-h-0 sm:gap-3 sm:p-5"
          >
            <div className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${bg}`}>
              <Icon className={`h-5 w-5 ${color}`} />
            </div>
            <div className="min-w-0">
              <p className="text-xl font-bold tabular-nums text-on-surface sm:text-2xl">
                {value.toLocaleString(PT)}
              </p>
              <p className="mt-0.5 text-[11px] leading-snug text-outline sm:text-xs">{label}</p>
            </div>
          </div>
        ))}
      </div>

      {/* Expiring subscriptions */}
      <div>
        <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-widest text-outline">
              Expiram em breve
            </p>
            <p className="mt-1 text-xs text-outline">
              Assinaturas com validade definida nos próximos {expiringDays} dias
            </p>
          </div>
          <AdminFilterChips
            title="Janela"
            chips={[
              {
                value: '7',
                label: '7 dias',
                count: overview.expiringWithin7Days,
                href: plansListPath('7'),
              },
              {
                value: '30',
                label: '30 dias',
                count: overview.expiringWithin30Days,
                href: plansListPath('30'),
              },
            ]}
            activeValue={expiringWindow}
          />
        </div>

        {expiring.length === 0 ? (
          <div className="rounded-2xl border border-outline-variant/20 bg-surface-container-low py-10 text-center dark:bg-surface-container">
            <Clock className="mx-auto h-8 w-8 text-outline/60" />
            <p className="mt-3 text-sm font-medium text-on-surface">Nenhuma assinatura expirando</p>
            <p className="mt-1 text-xs text-outline">
              Não há planos com validade nos próximos {expiringDays} dias.
            </p>
          </div>
        ) : (
          <>
            <ul className="space-y-3 md:hidden">
              {expiring.map((sub) => {
                const accent = planAccent(sub.planSlug)
                const urgency = urgencyStyle(sub.daysLeft)
                return (
                  <li
                    key={sub.businessId}
                    className="rounded-2xl border border-outline-variant/20 bg-surface-container-low p-4 dark:bg-surface-container"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold text-on-surface">{sub.businessName}</p>
                        {sub.ownerEmail ? (
                          <a
                            href={`mailto:${sub.ownerEmail}`}
                            className="mt-1 flex cursor-pointer items-center gap-1.5 break-all text-xs text-on-surface-variant hover:text-primary"
                          >
                            <Mail className="h-3.5 w-3.5 shrink-0" />
                            {sub.ownerEmail}
                          </a>
                        ) : null}
                      </div>
                      <span
                        className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${urgency.badge}`}
                      >
                        {sub.daysLeft <= 7 ? (
                          <AlertTriangle className="h-3 w-3 shrink-0" />
                        ) : null}
                        {sub.daysLeft === 0
                          ? 'Hoje'
                          : sub.daysLeft === 1
                            ? '1 dia'
                            : `${sub.daysLeft} dias`}
                      </span>
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${accent.badge}`}>
                        {sub.planName}
                      </span>
                      <span className="text-xs text-outline">até {formatExpiresAt(sub.expiresAt)}</span>
                    </div>

                    {sub.notes ? (
                      <p className="mt-2 text-xs leading-relaxed text-on-surface-variant">{sub.notes}</p>
                    ) : null}

                    <div className="mt-3 flex flex-wrap gap-2 border-t border-outline-variant/15 pt-3">
                      {sub.ownerEmail ? (
                        <Link
                          href={`/admin/contas?q=${encodeURIComponent(sub.ownerEmail)}`}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-primary/10 px-2.5 py-1.5 text-[11px] font-semibold text-primary transition-colors hover:bg-primary/20"
                        >
                          Ver conta
                          <ArrowRight className="h-3 w-3" />
                        </Link>
                      ) : null}
                      <Link
                        href={`/admin/contas?q=${encodeURIComponent(sub.businessName)}`}
                        className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-surface-container px-2.5 py-1.5 text-[11px] font-semibold text-on-surface-variant transition-colors hover:bg-surface-container-highest/50"
                      >
                        Ver negócio
                        <ArrowRight className="h-3 w-3" />
                      </Link>
                    </div>
                  </li>
                )
              })}
            </ul>

            <div className="hidden overflow-hidden rounded-2xl bg-surface-container-low dark:bg-surface-container md:block">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-outline-variant/30">
                      <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-widest text-outline">
                        Negócio
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-widest text-outline">
                        Dono
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-widest text-outline">
                        Plano
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-widest text-outline">
                        Expira em
                      </th>
                      <th className="px-4 py-3 text-right text-xs font-bold uppercase tracking-widest text-outline">
                        Restam
                      </th>
                      <th className="px-4 py-3 text-right text-xs font-bold uppercase tracking-widest text-outline">
                        Ação
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {expiring.map((sub) => {
                      const accent = planAccent(sub.planSlug)
                      const urgency = urgencyStyle(sub.daysLeft)
                      return (
                        <tr
                          key={sub.businessId}
                          className="border-b border-outline-variant/15 transition-colors hover:bg-surface-container-highest/30"
                        >
                          <td className="px-4 py-3">
                            <p className="font-medium text-on-surface">{sub.businessName}</p>
                            {sub.notes ? (
                              <p className="mt-0.5 max-w-[220px] truncate text-[10px] text-outline" title={sub.notes}>
                                {sub.notes}
                              </p>
                            ) : null}
                          </td>
                          <td className="px-4 py-3">
                            {sub.ownerEmail ? (
                              <a
                                href={`mailto:${sub.ownerEmail}`}
                                className="flex cursor-pointer items-center gap-1.5 text-xs text-on-surface-variant hover:text-primary"
                              >
                                <Mail className="h-3 w-3 shrink-0" />
                                {sub.ownerEmail}
                              </a>
                            ) : (
                              <span className="text-xs text-outline">—</span>
                            )}
                          </td>
                          <td className="px-4 py-3">
                            <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${accent.badge}`}>
                              {sub.planName}
                            </span>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-xs text-on-surface-variant">
                            {formatExpiresAt(sub.expiresAt)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <span
                              className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${urgency.badge}`}
                            >
                              {sub.daysLeft <= 7 ? (
                                <AlertTriangle className="h-3 w-3 shrink-0" />
                              ) : null}
                              {sub.daysLeft === 0
                                ? 'Hoje'
                                : sub.daysLeft === 1
                                  ? '1 dia'
                                  : `${sub.daysLeft} dias`}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-right">
                            {sub.ownerEmail ? (
                              <Link
                                href={`/admin/contas?q=${encodeURIComponent(sub.ownerEmail)}`}
                                className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-primary hover:underline"
                              >
                                Gerenciar
                                <ArrowRight className="h-3 w-3" />
                              </Link>
                            ) : (
                              <Link
                                href={`/admin/contas?q=${encodeURIComponent(sub.businessName)}`}
                                className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-primary hover:underline"
                              >
                                Ver negócio
                                <ArrowRight className="h-3 w-3" />
                              </Link>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Plan catalog */}
      <div>
        <p className="mb-3 text-xs font-extrabold uppercase tracking-widest text-outline">
          Catálogo de planos
        </p>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {PLAN_CATALOG_LIST.map((plan) => {
            const marketing = getPlanMarketingContent(plan.slug)
            const accent = planAccent(plan.slug)
            const count = overview.planCounts[plan.slug] ?? 0
            const isPro = plan.slug === 'pro'
            const priceLabel = formatPlanPriceLabel(plan.slug, plan.priceCents)

            return (
              <article
                key={plan.slug}
                className={[
                  'relative flex flex-col rounded-2xl border p-5 transition-shadow',
                  isPro
                    ? 'border-primary/20 bg-gradient-to-b from-primary/[0.08] via-primary/[0.03] to-surface-container-lowest shadow-md ring-1 ring-primary/10 dark:to-surface-container'
                    : 'border-outline-variant/25 bg-surface-container-lowest dark:bg-surface-container',
                ].join(' ')}
              >
                {isPro ? (
                  <span className="absolute -top-3 left-5 inline-flex items-center gap-1 rounded-full gradient-primary px-3 py-1 text-[10px] font-bold uppercase tracking-wide text-on-primary shadow-sm">
                    <Star className="h-3 w-3 fill-on-primary" />
                    Recomendado
                  </span>
                ) : null}

                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h2 className="text-lg font-bold text-on-surface">{plan.name}</h2>
                    <p className="mt-1 text-xs leading-relaxed text-outline">{marketing.tagline}</p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${accent.badge}`}
                  >
                    {count.toLocaleString(PT)} neg.
                  </span>
                </div>

                <div className="mt-4 flex items-baseline gap-1">
                  <span className="text-2xl font-bold text-on-surface">{priceLabel}</span>
                  {!isCustomPricingPlan(plan.slug) && plan.priceCents > 0 ? (
                    <span className="text-xs text-outline">/mês</span>
                  ) : null}
                </div>

                <div
                  className={[
                    'mt-4 flex flex-col gap-2 rounded-xl border p-3',
                    isPro
                      ? 'border-primary/15 bg-white/60 dark:bg-surface-container-lowest/80'
                      : 'border-outline-variant/30 bg-surface-container-low/50',
                  ].join(' ')}
                >
                  {(
                    [
                      { icon: Users, label: 'Profissionais', value: plan.limits.max_professionals },
                      { icon: ClipboardList, label: 'Secretariado', value: plan.limits.max_secretaries },
                      { icon: MapPin, label: 'Unidades', value: plan.limits.max_locations },
                    ] as const
                  ).map(({ icon: Icon, label, value }) => (
                    <div key={label} className="flex items-center justify-between gap-3">
                      <span className="inline-flex min-w-0 items-center gap-1.5 text-[11px] font-medium text-on-surface-variant">
                        <Icon className="h-3.5 w-3.5 shrink-0 text-primary/70" aria-hidden />
                        <span className="truncate">{label}</span>
                      </span>
                      <span className="shrink-0 text-sm font-bold tabular-nums text-on-surface">
                        {formatLimit(value)}
                      </span>
                    </div>
                  ))}
                </div>

                <ul className="mt-4 flex-1 space-y-1.5">
                  {marketing.highlights.slice(0, 4).map((item) => (
                    <li key={item} className="flex gap-2 text-xs leading-snug text-on-surface-variant">
                      <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-primary/60" />
                      {item}
                    </li>
                  ))}
                </ul>

                <div className="mt-5 flex flex-wrap gap-2 border-t border-outline-variant/15 pt-4">
                  <Link
                    href={`/admin/contas?plan=${plan.slug}`}
                    className={[
                      'inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors sm:flex-initial',
                      isPro
                        ? 'bg-primary text-on-primary hover:opacity-90'
                        : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-highest/50',
                    ].join(' ')}
                  >
                    Ver negócios
                    <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                  </Link>
                </div>
              </article>
            )
          })}
        </div>
      </div>

      {/* Distribution summary */}
      <div>
        <p className="mb-3 text-xs font-extrabold uppercase tracking-widest text-outline">
          Distribuição por plano
        </p>
        <div className="overflow-hidden rounded-2xl bg-surface-container-low dark:bg-surface-container">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-outline-variant/30">
                  <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-widest text-outline">
                    Plano
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-widest text-outline">
                    Preço
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-bold uppercase tracking-widest text-outline">
                    Negócios
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-bold uppercase tracking-widest text-outline">
                    % do total
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-bold uppercase tracking-widest text-outline">
                    Ação
                  </th>
                </tr>
              </thead>
              <tbody>
                {PLAN_CATALOG_LIST.map((plan) => {
                  const count = overview.planCounts[plan.slug] ?? 0
                  const pct =
                    overview.totalBusinesses > 0
                      ? Math.round((count / overview.totalBusinesses) * 100)
                      : 0
                  const accent = planAccent(plan.slug)

                  return (
                    <tr
                      key={plan.slug}
                      className="border-b border-outline-variant/15 transition-colors hover:bg-surface-container-highest/30"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${accent.badge}`}
                          >
                            {plan.name}
                          </span>
                          {plan.slug === 'pro' ? (
                            <Star className="h-3.5 w-3.5 text-primary" aria-hidden />
                          ) : null}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-on-surface-variant">
                        {formatPlanPriceLabel(plan.slug, plan.priceCents)}
                        {!isCustomPricingPlan(plan.slug) && plan.priceCents > 0 ? '/mês' : ''}
                      </td>
                      <td className="px-4 py-3 text-right font-bold tabular-nums text-on-surface">
                        {count.toLocaleString(PT)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-on-surface-variant">
                        {pct}%
                      </td>
                      <td className="px-4 py-3 text-right">
                        <Link
                          href={`/admin/contas?plan=${plan.slug}`}
                          className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-primary hover:underline"
                        >
                          Filtrar
                          <ArrowRight className="h-3 w-3" />
                        </Link>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {!canAssignPlans ? (
        <p className="rounded-2xl border border-outline-variant/20 bg-surface-container-low px-4 py-3 text-xs text-outline dark:bg-surface-container">
          Atribuição e alteração de planos exige perfil de administrador com acesso total. Você pode
          consultar a distribuição e filtrar negócios por plano.
        </p>
      ) : null}
    </div>
  )
}
