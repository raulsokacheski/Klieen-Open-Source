import { isPlanAvailableForCheckout } from '@/lib/billing/asaas/constants'
import { isPlanSlug } from '@/lib/plans/catalog'
import type { PlanSlug } from '@/lib/plans/types'

/** URL da Route Handler que ativa o negócio e redireciona ao checkout. */
export function buildPreparePlanCheckoutUrl(planSlug: PlanSlug, businessId: string): string {
  const params = new URLSearchParams({
    planSlug,
    businessId,
  })
  return `/api/billing/prepare-plan-checkout?${params.toString()}`
}

export function parsePreparePlanCheckoutParams(
  planSlugRaw: string | null,
  businessIdRaw: string | null,
): { planSlug: PlanSlug; businessId: string } | { error: string } {
  const planSlug = planSlugRaw?.trim() ?? ''
  const businessId = businessIdRaw?.trim() ?? ''

  if (!planSlug || !isPlanSlug(planSlug) || !isPlanAvailableForCheckout(planSlug)) {
    return { error: 'Plano inválido.' }
  }
  if (!businessId) {
    return { error: 'Selecione um negócio para assinar.' }
  }

  return { planSlug, businessId }
}

export const ACTIVE_BUSINESS_COOKIE = 'active_business_id' as const

export const ACTIVE_BUSINESS_COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: 'lax' as const,
  secure: process.env.NODE_ENV === 'production',
  maxAge: 60 * 60 * 24 * 365,
  path: '/',
}
