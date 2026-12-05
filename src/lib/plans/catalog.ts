import type { PlanCatalogEntry, PlanFeatureKey, PlanFeatures, PlanLimits, PlanSlug } from './types'

const BASE_FEATURES: PlanFeatures = {
  prontuario: false,
  professional_invite: false,
  advance_reminders: false,
  return_reminders: false,
  whatsapp_transactional_submitted: false,
  whatsapp_transactional_accepted: false,
  whatsapp_transactional_cancelled: false,
  whatsapp_transactional_rescheduled: false,
  whatsapp_agenda_preview: false,
  whatsapp_templates_edit: false,
  whatsapp_evolution_own: false,
  landing_customization: false,
  financeiro_basico: false,
  /** Reservado: exportações/DRE avançado — hoje coberto por financeiro_basico + relatorios. */
  financeiro_avancado: false,
  relatorios: false,
  /** Reservado: escala multi-unidade — enforcement via limits (max_*). */
  multiconsultorio: false,
}

function features(partial: Partial<PlanFeatures>): PlanFeatures {
  return { ...BASE_FEATURES, ...partial }
}

const PRO_TIER_FEATURES = features({
  prontuario: true,
  professional_invite: true,
  advance_reminders: true,
  return_reminders: true,
  whatsapp_transactional_submitted: true,
  whatsapp_transactional_accepted: true,
  whatsapp_transactional_cancelled: true,
  whatsapp_transactional_rescheduled: true,
  whatsapp_agenda_preview: true,
  whatsapp_templates_edit: true,
  whatsapp_evolution_own: true,
  landing_customization: true,
  financeiro_basico: true,
  financeiro_avancado: true,
  relatorios: true,
  multiconsultorio: true,
})

/** TypeScript mirror of subscription_plans seed — enforcement source alongside DB. */
export const PLAN_CATALOG: Record<PlanSlug, PlanCatalogEntry> = {
  gratis: {
    slug: 'gratis',
    name: 'Grátis',
    description: 'Agenda e agendamento online para começar.',
    priceCents: 0,
    sortOrder: 1,
    limits: { max_professionals: 1, max_locations: 1, max_secretaries: 0 },
    features: features({}),
  },
  basico: {
    slug: 'basico',
    name: 'Básico',
    description: 'Ficha clínica e avisos WhatsApp com textos padrão.',
    priceCents: 3990,
    sortOrder: 2,
    limits: { max_professionals: 2, max_locations: 2, max_secretaries: 1 },
    features: features({
      prontuario: true,
      professional_invite: true,
      advance_reminders: true,
      whatsapp_transactional_submitted: true,
      whatsapp_transactional_accepted: true,
      whatsapp_transactional_cancelled: true,
      whatsapp_transactional_rescheduled: true,
      financeiro_basico: true,
    }),
  },
  pro: {
    slug: 'pro',
    name: 'Pro',
    description: 'Personalize tudo — landing, mensagens e relatórios. Recomendado.',
    priceCents: 5990,
    sortOrder: 3,
    limits: { max_professionals: 5, max_locations: 5, max_secretaries: 2 },
    features: PRO_TIER_FEATURES,
  },
  clinica: {
    slug: 'clinica',
    name: 'Clínica',
    description: 'Tudo do Pro para clínicas com equipe maior.',
    priceCents: 9990,
    sortOrder: 4,
    limits: { max_professionals: 10, max_locations: 10, max_secretaries: 3 },
    features: PRO_TIER_FEATURES,
  },
  apoiador: {
    slug: 'apoiador',
    name: 'Apoiador',
    description: 'Acesso direto ao grupo Dev para influenciar e melhorar o KLIEEN.',
    priceCents: 25990,
    sortOrder: 5,
    limits: { max_professionals: 20, max_locations: 20, max_secretaries: 4 },
    features: PRO_TIER_FEATURES,
  },
  enterprise: {
    slug: 'enterprise',
    name: 'Enterprise',
    description: 'Plano sob medida para operações com escopo e condições comerciais personalizadas.',
    priceCents: 0,
    sortOrder: 6,
    limits: { max_professionals: null, max_locations: null, max_secretaries: null },
    features: PRO_TIER_FEATURES,
  },
}

export const PLAN_CATALOG_LIST: PlanCatalogEntry[] = Object.values(PLAN_CATALOG).sort(
  (a, b) => a.sortOrder - b.sortOrder,
)

/**
 * Planos que permanecem no catálogo e no billing (assinantes legados),
 * mas não entram na oferta pública (cards, comparativo, checkout novo).
 */
export const PLAN_SLUGS_HIDDEN_FROM_PUBLIC_OFFER = ['basico'] as const satisfies readonly PlanSlug[]

export function isPlanPubliclyOffered(slug: PlanSlug): boolean {
  return !(PLAN_SLUGS_HIDDEN_FROM_PUBLIC_OFFER as readonly string[]).includes(slug)
}

/** Catálogo visível na página de planos / settings / marketing. */
export function getPublicPlanCatalogList(): PlanCatalogEntry[] {
  return PLAN_CATALOG_LIST.filter((p) => isPlanPubliclyOffered(p.slug))
}

export function isPlanSlug(value: string): value is PlanSlug {
  return value in PLAN_CATALOG
}

/**
 * Lê limits do JSON do banco. Chaves ausentes usam `fallback` (catálogo),
 * para não tratar `max_secretaries` faltando como ilimitado antes da migration.
 * `null` explícito no JSON continua significando ilimitado.
 */
export function parsePlanLimits(raw: unknown, fallback?: PlanLimits): PlanLimits {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const base = fallback ?? {
    max_professionals: null,
    max_locations: null,
    max_secretaries: null,
  }
  return {
    max_professionals:
      'max_professionals' in obj ? parseLimit(obj.max_professionals) : base.max_professionals,
    max_locations: 'max_locations' in obj ? parseLimit(obj.max_locations) : base.max_locations,
    max_secretaries:
      'max_secretaries' in obj ? parseLimit(obj.max_secretaries) : base.max_secretaries,
  }
}

function parseLimit(value: unknown): number | null {
  if (value === null || value === undefined) return null
  const n = Number(value)
  return Number.isFinite(n) && n >= 0 ? n : null
}

export function parsePlanFeatures(raw: unknown): PlanFeatures {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
  const out = { ...BASE_FEATURES }
  for (const key of Object.keys(BASE_FEATURES) as PlanFeatureKey[]) {
    out[key] = obj[key] === true
  }
  return out
}

export function formatPlanPrice(priceCents: number): string {
  if (priceCents === 0) return 'R$ 0'
  const reais = priceCents / 100
  return reais.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

export function isCustomPricingPlan(slug: PlanSlug): boolean {
  return slug === 'enterprise'
}

/** Preço para exibição — Enterprise não tem valor público. */
export function formatPlanPriceLabel(slug: PlanSlug, priceCents: number): string {
  if (isCustomPricingPlan(slug)) return 'Sob consulta'
  return formatPlanPrice(priceCents)
}

/** Plano de destino tem preço mensal maior que o de origem. */
export function isPlanUpgrade(fromSlug: PlanSlug, toSlug: PlanSlug): boolean {
  return PLAN_CATALOG[toSlug].priceCents > PLAN_CATALOG[fromSlug].priceCents
}

/** Plano de destino tem preço mensal menor que o de origem (ambos pagos). */
export function isPlanDowngrade(fromSlug: PlanSlug, toSlug: PlanSlug): boolean {
  return (
    PLAN_CATALOG[fromSlug].priceCents > 0 &&
    PLAN_CATALOG[toSlug].priceCents > 0 &&
    PLAN_CATALOG[toSlug].priceCents < PLAN_CATALOG[fromSlug].priceCents
  )
}
