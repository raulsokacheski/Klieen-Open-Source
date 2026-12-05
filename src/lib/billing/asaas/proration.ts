import 'server-only'

import { PLAN_CATALOG } from '@/lib/plans/catalog'
import { withKlieenBillingMerchant } from '@/lib/billing/klieen-billing-disclosure'
import type { UpgradeProrationResult } from '@/lib/billing/asaas/proration-logic'

export {
  calculateUpgradeProration,
  formatTodaySaoPaulo,
  inferCycleStartFromEnd,
  isPlanUpgrade,
  resolvePlanMonthlyPriceBrl,
  type UpgradeProrationResult,
} from '@/lib/billing/asaas/proration-logic'

/** Descrição curta na fatura/histórico — detalhes do proporcional ficam só no checkout. */
export function buildUpgradeProrationPaymentDescription(
  proration: UpgradeProrationResult,
  businessName: string,
): string {
  const fromName = PLAN_CATALOG[proration.fromPlanSlug].name
  const toName = PLAN_CATALOG[proration.toPlanSlug].name

  return withKlieenBillingMerchant(
    `Upgrade proporcional ${fromName} → ${toName} — ${businessName}`,
  )
}

/** Mesmo padrão das demais assinaturas — evita texto longo no histórico. */
export function buildUpgradeRenewalSubscriptionDescription(
  proration: UpgradeProrationResult,
  businessName: string,
): string {
  const toName = PLAN_CATALOG[proration.toPlanSlug].name
  return withKlieenBillingMerchant(`KLIEEN ${toName} — ${businessName}`)
}
