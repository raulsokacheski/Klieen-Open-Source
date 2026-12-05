import Link from 'next/link'
import { ArrowRight, Check, ClipboardList, MapPin, Star, Users } from 'lucide-react'
import { formatPlanPriceLabel, isCustomPricingPlan } from '@/lib/plans/catalog'
import { getMarketingCommunityAnchorProps } from '@/lib/marketing-links'
import { isPlanAvailableForCheckout } from '@/lib/billing/asaas/constants'
import { PlanCheckoutButton } from '@/components/plans/PlanCheckoutButton'
import type { PlanLimits, PlanSlug } from '@/lib/plans/types'

type PlanPreview = {
  slug: PlanSlug
  name: string
  priceCents: number
  tagline: string
  limits: PlanLimits
}

function formatLimit(value: number | null): string {
  return value === null ? '∞' : String(value)
}

function PlanPrice({ slug, priceCents }: { slug: PlanSlug; priceCents: number }) {
  return (
    <span className="mt-1 block text-lg font-bold leading-none text-primary">
      {formatPlanPriceLabel(slug, priceCents)}
      {!isCustomPricingPlan(slug) ? (
        <span className="ml-0.5 text-xs font-normal text-outline">/mês</span>
      ) : null}
    </span>
  )
}

type Props = {
  plan: PlanPreview
  isCurrent: boolean
  checkoutBusinessId: string | null
}

export function PlanSettingsMarketingCard({
  plan,
  isCurrent,
  checkoutBusinessId,
}: Props) {
  const isPro = plan.slug === 'pro'
  const community = getMarketingCommunityAnchorProps()
  const detailsHref = checkoutBusinessId
    ? `/planos?businessId=${checkoutBusinessId}#comparativo`
    : '/planos#comparativo'
  const canCheckout = Boolean(checkoutBusinessId && isPlanAvailableForCheckout(plan.slug) && !isCurrent)

  return (
    <article
      className={[
        'flex flex-col rounded-xl border p-3.5',
        isPro
          ? 'border-primary/25 bg-primary/[0.04]'
          : 'border-outline-variant/40 bg-surface-container-low/40',
      ].join(' ')}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 text-sm font-bold text-on-surface">
          {isPro ? <Star className="h-3.5 w-3.5 fill-primary text-primary" /> : null}
          {plan.name}
        </span>
        {isCurrent ? (
          <span className="inline-flex items-center gap-0.5 rounded-full bg-primary/15 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-primary">
            <Check className="h-3 w-3" />
            Atual
          </span>
        ) : null}
      </div>

      <PlanPrice slug={plan.slug} priceCents={plan.priceCents} />

      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11px] font-medium text-on-surface-variant">
        <span className="inline-flex items-center gap-1 rounded-md bg-surface-container-high/50 px-1.5 py-0.5">
          <Users className="h-3 w-3 text-primary/70" />
          {formatLimit(plan.limits.max_professionals)} prof.
        </span>
        <span className="inline-flex items-center gap-1 rounded-md bg-surface-container-high/50 px-1.5 py-0.5">
          <ClipboardList className="h-3 w-3 text-primary/70" />
          {formatLimit(plan.limits.max_secretaries)} secret.
        </span>
        <span className="inline-flex items-center gap-1 rounded-md bg-surface-container-high/50 px-1.5 py-0.5">
          <MapPin className="h-3 w-3 text-primary/70" />
          {formatLimit(plan.limits.max_locations)} unid.
        </span>
      </div>

      <p className="mt-2 flex-1 text-xs leading-relaxed text-on-surface-variant">{plan.tagline}</p>

      <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-outline-variant/25 pt-3">
        <Link
          href={detailsHref}
          className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-primary/30 bg-primary/5 px-3 py-1.5 text-[11px] font-bold text-primary transition hover:bg-primary/10"
        >
          Ver detalhes
          <ArrowRight className="h-3 w-3" />
        </Link>

        {isCurrent ? (
          <span className="inline-flex items-center gap-1 rounded-lg border border-primary/20 bg-primary/5 px-3 py-1.5 text-[11px] font-bold text-primary">
            <Check className="h-3 w-3" />
            Plano atual
          </span>
        ) : canCheckout ? (
          <PlanCheckoutButton
            businessId={checkoutBusinessId!}
            planSlug={plan.slug}
            className={[
              'inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-bold disabled:opacity-60',
              isPro
                ? 'gradient-primary text-on-primary'
                : 'border border-outline-variant/50 bg-surface-container text-on-surface hover:bg-surface-container-high',
            ].join(' ')}
          />
        ) : plan.slug === 'enterprise' ? (
          <a
            {...community}
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-secondary px-3 py-1.5 text-[11px] font-bold text-on-secondary transition hover:brightness-105"
          >
            Falar com equipe
            <ArrowRight className="h-3 w-3" />
          </a>
        ) : plan.slug === 'gratis' ? (
          <span className="inline-flex items-center rounded-lg border border-outline-variant/40 bg-surface-container-high/50 px-3 py-1.5 text-[11px] font-medium text-outline">
            Sem assinatura
          </span>
        ) : null}
      </div>
    </article>
  )
}
