import { Fragment } from 'react'
import { Check, Minus, Star } from 'lucide-react'
import { getPublicPlanCatalogList, formatPlanPriceLabel, isCustomPricingPlan } from '@/lib/plans/catalog'
import { getPlanComparisonMatrix, type PlanComparisonValue } from '@/lib/plans/plan-comparison'
import type { PlanSlug } from '@/lib/plans/types'

type Props = {
  currentPlanSlug?: PlanSlug | null
}

function ComparisonCellValue({ value }: { value: PlanComparisonValue }) {
  if (value === true) {
    return <Check className="h-4 w-4 text-primary" strokeWidth={3} aria-label="Incluído" />
  }
  if (value === false) {
    return <Minus className="h-4 w-4 text-outline-variant" aria-label="Não incluído" />
  }
  return <span className="text-sm font-semibold text-on-surface">{value}</span>
}

export function PlanComparisonTable({ currentPlanSlug = null }: Props) {
  const plans = getPublicPlanCatalogList()
  const groups = getPlanComparisonMatrix()

  return (
    <div className="overflow-hidden rounded-2xl border border-outline-variant/40 bg-surface-container-lowest">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] border-collapse text-left">
          <caption className="sr-only">Comparativo de recursos por plano KLIEEN</caption>
          <thead>
            <tr>
              <th
                scope="col"
                className="sticky left-0 z-20 border-b border-outline-variant/40 bg-surface-container-lowest px-4 py-4 align-bottom text-xs font-semibold uppercase tracking-wider text-outline"
              >
                Recursos
              </th>
              {plans.map((plan) => {
                const isPro = plan.slug === 'pro'
                const isCurrent = plan.slug === currentPlanSlug
                const priceLabel = formatPlanPriceLabel(plan.slug, plan.priceCents)
                return (
                  <th
                    scope="col"
                    key={plan.slug}
                    className={[
                      'border-b border-outline-variant/40 px-3 py-4 text-center align-bottom',
                      isPro ? 'bg-primary/[0.06]' : '',
                    ].join(' ')}
                  >
                    {isPro ? (
                      <span className="mb-1.5 inline-flex items-center gap-1 rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-primary">
                        <Star className="h-2.5 w-2.5 fill-primary" />
                        Recomendado
                      </span>
                    ) : isCurrent ? (
                      <span className="mb-1.5 inline-flex rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-primary">
                        Seu plano
                      </span>
                    ) : null}
                    <span className="block text-sm font-bold text-on-surface">{plan.name}</span>
                    <span className="mt-0.5 block text-xs font-semibold text-primary">
                      {priceLabel}
                      {!isCustomPricingPlan(plan.slug) ? (
                        <span className="font-normal text-outline">/mês</span>
                      ) : null}
                    </span>
                  </th>
                )
              })}
            </tr>
          </thead>
          <tbody>
            {groups.map((group) => (
              <Fragment key={group.title}>
                <tr>
                  <th
                    scope="colgroup"
                    className="sticky left-0 z-10 border-b border-outline-variant/30 bg-surface-container-low px-4 py-2 text-left text-[11px] font-bold uppercase tracking-wider text-on-surface-variant"
                  >
                    {group.title}
                  </th>
                  <td
                    colSpan={plans.length}
                    className="border-b border-outline-variant/30 bg-surface-container-low"
                  />
                </tr>
                {group.rows.map((row) => (
                  <tr key={`${group.title}-${row.label}`} className="group/row">
                    <th
                      scope="row"
                      className="sticky left-0 z-10 border-b border-outline-variant/20 bg-surface-container-lowest px-4 py-3 text-left align-top font-normal group-hover/row:bg-surface-container-low/60"
                    >
                      <span className="block text-sm text-on-surface">{row.label}</span>
                      {row.hint ? (
                        <span className="mt-0.5 block text-xs text-outline">{row.hint}</span>
                      ) : null}
                    </th>
                    {plans.map((plan) => {
                      const isPro = plan.slug === 'pro'
                      return (
                        <td
                          key={plan.slug}
                          className={[
                            'border-b border-outline-variant/20 px-3 py-3 text-center align-middle',
                            isPro ? 'bg-primary/[0.06]' : '',
                          ].join(' ')}
                        >
                          <span className="inline-flex items-center justify-center">
                            <ComparisonCellValue value={row.values[plan.slug]} />
                          </span>
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
