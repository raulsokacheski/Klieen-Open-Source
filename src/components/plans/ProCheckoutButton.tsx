'use client'

import { PlanCheckoutButton } from './PlanCheckoutButton'

type Props = {
  businessId: string
  label?: string
  discountPercent?: number
}

/** Atalho para checkout do plano Pro. */
export function ProCheckoutButton({ businessId, label, discountPercent }: Props) {
  return (
    <PlanCheckoutButton
      businessId={businessId}
      planSlug="pro"
      label={label}
      discountPercent={discountPercent}
    />
  )
}
