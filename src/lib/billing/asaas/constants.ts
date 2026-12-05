import type { PlanSlug } from '@/lib/plans/types'
import {
  isPlanSlug,
  PLAN_CATALOG,
  isCustomPricingPlan,
  isPlanPubliclyOffered,
} from '@/lib/plans/catalog'

/** Planos com preço fixo mensal cobráveis via Asaas (sem Enterprise). Inclui Básico legado. */
export const ASAAS_BILLABLE_PLAN_SLUGS = ['basico', 'pro', 'clinica', 'apoiador'] as const satisfies readonly PlanSlug[]

/** Dias após inadimplência/cancelamento antes de downgrade automático para Grátis. */
export const ASAAS_BILLING_GRACE_DAYS = 7

/** Horas para pagar após iniciar checkout antes de cancelar cobrança pendente no Asaas. */
export const ASAAS_CHECKOUT_PAYMENT_DEADLINE_HOURS = 24

/** Dias antes do vencimento para exibir cobrança de renovação com botão "Pagar". */
export const ASAAS_MANUAL_PAY_WINDOW_DAYS = 5

/** Formas de pagamento permitidas (sem boleto). */
export const ASAAS_RECURRING_BILLING_TYPES = ['PIX', 'CREDIT_CARD'] as const

/** Grupo geral no painel Asaas — todos os assinantes KLIEEN. */
export const ASAAS_CUSTOMER_GROUP_NAME = 'Klieen'

/** Nomes exatos dos grupos por plano no painel Asaas (prefixo `Klieen - …`). */
export const ASAAS_PLAN_CUSTOMER_GROUP_NAMES: Partial<Record<PlanSlug, string>> = {
  basico: 'Klieen - Basico',
  pro: 'Klieen - Pro',
  clinica: 'Klieen - Clínica',
  apoiador: 'Klieen - Apoiador',
  enterprise: 'Klieen - Enterprise',
}

export function resolveAsaasPlanCustomerGroupName(planSlug: PlanSlug): string | null {
  return ASAAS_PLAN_CUSTOMER_GROUP_NAMES[planSlug] ?? null
}

/** Grupos Asaas do cliente: sempre `Klieen` + grupo do plano quando houver. */
export function resolveAsaasCustomerGroupNames(planSlug: PlanSlug | null | undefined): string[] {
  const groups = [ASAAS_CUSTOMER_GROUP_NAME]
  const planGroup = planSlug ? resolveAsaasPlanCustomerGroupName(planSlug) : null
  if (planGroup && planGroup !== ASAAS_CUSTOMER_GROUP_NAME) {
    groups.push(planGroup)
  }
  return groups
}

export type AsaasRecurringBillingType = (typeof ASAAS_RECURRING_BILLING_TYPES)[number]

export function isAsaasRecurringBillingType(value: string): value is AsaasRecurringBillingType {
  return (ASAAS_RECURRING_BILLING_TYPES as readonly string[]).includes(value)
}

export function parseAsaasCheckoutPaymentMethod(
  raw: string | null | undefined,
): AsaasRecurringBillingType {
  const normalized = raw?.trim().toUpperCase()
  if (normalized === 'PIX') return 'PIX'
  if (normalized === 'CREDIT_CARD' || normalized === 'CREDIT CARD') return 'CREDIT_CARD'
  return 'CREDIT_CARD'
}

export type AsaasBillablePlanSlug = (typeof ASAAS_BILLABLE_PLAN_SLUGS)[number]

export function isAsaasBillablePlan(slug: string): slug is AsaasBillablePlanSlug {
  if (!isPlanSlug(slug)) return false
  if (isCustomPricingPlan(slug)) return false
  return PLAN_CATALOG[slug].priceCents > 0 && (ASAAS_BILLABLE_PLAN_SLUGS as readonly string[]).includes(slug)
}

/** Checkout / troca de plano ofertados na UI (exclui planos ocultos como o Básico). */
export function isPlanAvailableForCheckout(slug: string): slug is AsaasBillablePlanSlug {
  return isAsaasBillablePlan(slug) && isPlanPubliclyOffered(slug)
}

const EXTERNAL_REF_SEP = '|'

export function buildAsaasExternalReference(businessId: string, planSlug: PlanSlug): string {
  return `${businessId}${EXTERNAL_REF_SEP}${planSlug}`
}

export function parseAsaasExternalReference(
  ref: string | null | undefined,
): { businessId: string; planSlug: PlanSlug } | null {
  const raw = ref?.trim()
  if (!raw) return null

  const sep = raw.indexOf(EXTERNAL_REF_SEP)
  if (sep === -1) {
    // Legado: só business_id → assume Pro
    if (/^[0-9a-f-]{36}$/i.test(raw)) {
      return { businessId: raw, planSlug: 'pro' }
    }
    return null
  }

  const businessId = raw.slice(0, sep)
  const planSlug = raw.slice(sep + 1)
  if (!businessId || !isAsaasBillablePlan(planSlug)) return null
  return { businessId, planSlug }
}
