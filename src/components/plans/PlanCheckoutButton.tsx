'use client'

import Link from 'next/link'
import { PLAN_CATALOG } from '@/lib/plans/catalog'
import { buildPreparePlanCheckoutUrl } from '@/lib/billing/prepare-plan-checkout'
import type { PlanSlug } from '@/lib/plans/types'

type Props = {
  businessId: string
  planSlug: PlanSlug
  label?: string
  discountPercent?: number
  className?: string
}

export function PlanCheckoutButton({
  businessId,
  planSlug,
  label,
  discountPercent,
  className = 'inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl gradient-primary px-4 py-2.5 text-sm font-bold text-on-primary disabled:opacity-60',
}: Props) {
  const planName = PLAN_CATALOG[planSlug].name
  const defaultLabel = `Assinar ${planName}`
  const buttonLabel = discountPercent
    ? `${label ?? defaultLabel} — ${discountPercent}% no 1º mês`
    : (label ?? defaultLabel)

  return (
    <Link
      href={buildPreparePlanCheckoutUrl(planSlug, businessId)}
      className={className}
    >
      {buttonLabel}
    </Link>
  )
}
