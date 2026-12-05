export const PLAN_SLUGS = ['gratis', 'basico', 'pro', 'clinica', 'apoiador', 'enterprise'] as const

export type PlanSlug = (typeof PLAN_SLUGS)[number]

export type PlanLimitKey = 'max_professionals' | 'max_locations' | 'max_secretaries'

export type PlanLimits = {
  max_professionals: number | null
  max_locations: number | null
  max_secretaries: number | null
}

export type PlanResourceUsage = {
  used: number
  limit: number | null
  remaining: number | null
  isAtLimit: boolean
}

/** Uso + resultado do gate de criação (para UI e server actions). */
export type PlanResourceAddGate = PlanResourceUsage & {
  canAdd: boolean
  blockedMessage: string | null
}

export type PlanFeatureKey =
  | 'prontuario'
  | 'professional_invite'
  | 'advance_reminders'
  | 'return_reminders'
  | 'whatsapp_transactional_submitted'
  | 'whatsapp_transactional_accepted'
  | 'whatsapp_transactional_cancelled'
  | 'whatsapp_transactional_rescheduled'
  | 'whatsapp_agenda_preview'
  | 'whatsapp_templates_edit'
  | 'whatsapp_evolution_own'
  | 'landing_customization'
  | 'financeiro_basico'
  | 'financeiro_avancado'
  | 'relatorios'
  | 'multiconsultorio'

export type PlanFeatures = Record<PlanFeatureKey, boolean>

export type PlanGateMode = 'read' | 'create' | 'update' | 'delete'

export type PlanCatalogEntry = {
  slug: PlanSlug
  name: string
  description: string
  priceCents: number
  sortOrder: number
  limits: PlanLimits
  features: PlanFeatures
}

export type BusinessSubscriptionRow = {
  id: string
  business_id: string
  plan_id: string
  starts_at: string
  expires_at: string | null
  assigned_by: string | null
  notes: string | null
  plan?: {
    slug: PlanSlug
    name: string
    description: string
    price_cents: number
    limits: PlanLimits
    features: PlanFeatures
  }
}

/** @deprecated Legacy user-level subscription — kept for admin migration only. */
export type UserSubscriptionRow = {
  id: string
  user_id: string
  plan_id: string
  starts_at: string
  expires_at: string | null
  assigned_by: string | null
  notes: string | null
  plan?: {
    slug: PlanSlug
    name: string
    description: string
    price_cents: number
    limits: PlanLimits
    features: PlanFeatures
  }
}

export type PlanCapabilities = {
  slug: PlanSlug
  name: string
  description: string
  priceCents: number
  limits: PlanLimits
  features: PlanFeatures
  expiresAt: string | null
  isExpired: boolean
}

export type PlanExpirationNotice = {
  daysLeft: number
  expiresAt: string
  planName: string
  planSlug: PlanSlug
  /** scheduled_expiry = admin/trial; asaas_* = cobrança recorrente */
  reason?: 'scheduled_expiry' | 'asaas_overdue' | 'asaas_cancelled' | 'asaas_downgrade_scheduled'
  scheduledPlanSlug?: PlanSlug
  scheduledPlanName?: string
}
