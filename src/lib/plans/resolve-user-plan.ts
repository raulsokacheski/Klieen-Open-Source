import 'server-only'

import { createAdminClient } from '@/lib/db-client/admin'
import { createClient } from '@/lib/db-client/server'
import {
  PLAN_CATALOG,
  isPlanSlug,
  parsePlanFeatures,
  parsePlanLimits,
} from './catalog'
import type {
  BusinessSubscriptionRow,
  PlanCapabilities,
  PlanExpirationNotice,
  PlanFeatureKey,
  PlanGateMode,
  PlanSlug,
} from './types'
import { getAsaasBillingNoticeForBusiness } from '@/lib/billing/asaas/lifecycle'
import { resolveEffectivePlanSlug } from '@/lib/billing/asaas/schedule-downgrade-logic'

export const EXPIRATION_WARNING_DAYS = 7

const SAO_PAULO_TZ = 'America/Sao_Paulo'

function isSubscriptionExpired(expiresAt: string | null): boolean {
  if (!expiresAt) return false
  return new Date(expiresAt).getTime() <= Date.now()
}

function resolveEffectiveSlug(
  planSlug: PlanSlug,
  expiresAt: string | null,
  scheduledPlanSlug: PlanSlug | null = null,
): PlanSlug {
  return resolveEffectivePlanSlug({
    storedPlanSlug: planSlug,
    expiresAt,
    scheduledPlanSlug,
  })
}

function rowToCapabilities(
  planSlug: PlanSlug,
  planName: string,
  planDescription: string,
  priceCents: number,
  limitsRaw: unknown,
  featuresRaw: unknown,
  expiresAt: string | null,
  scheduledPlanSlug: PlanSlug | null = null,
): PlanCapabilities {
  const effectiveSlug = resolveEffectiveSlug(planSlug, expiresAt, scheduledPlanSlug)
  const expiredToGratis = isSubscriptionExpired(expiresAt) && !scheduledPlanSlug
  const catalog = expiredToGratis ? PLAN_CATALOG.gratis : PLAN_CATALOG[effectiveSlug]
  const useStoredRow = effectiveSlug === planSlug && !expiredToGratis

  return {
    slug: effectiveSlug,
    name: catalog.name,
    description: catalog.description,
    priceCents: useStoredRow ? priceCents : catalog.priceCents,
    limits: parsePlanLimits(
      useStoredRow ? (limitsRaw ?? catalog.limits) : catalog.limits,
      catalog.limits,
    ),
    features: parsePlanFeatures(useStoredRow ? (featuresRaw ?? catalog.features) : catalog.features),
    expiresAt,
    isExpired: expiredToGratis,
  }
}

function defaultGratisCapabilities(): PlanCapabilities {
  const g = PLAN_CATALOG.gratis
  return {
    slug: 'gratis',
    name: g.name,
    description: g.description,
    priceCents: g.priceCents,
    limits: g.limits,
    features: g.features,
    expiresAt: null,
    isExpired: false,
  }
}

export function parseSubscriptionPlan(rawPlan: unknown): BusinessSubscriptionRow['plan'] | null {
  const plan = Array.isArray(rawPlan) ? rawPlan[0] : rawPlan
  if (!plan || typeof plan !== 'object') return null
  const p = plan as {
    slug: string
    name: string
    description: string
    price_cents: number
    limits: unknown
    features: unknown
  }
  if (!isPlanSlug(p.slug)) return null
  return {
    slug: p.slug,
    name: p.name,
    description: p.description,
    price_cents: p.price_cents,
    limits: parsePlanLimits(p.limits, PLAN_CATALOG[p.slug].limits),
    features: parsePlanFeatures(p.features),
  }
}

function pickSubscriptionRow(raw: unknown): {
  expires_at: string | null
  scheduled_plan_slug: string | null
  plan: unknown
} | null {
  if (!raw) return null
  if (Array.isArray(raw)) {
    return (raw[0] as {
      expires_at: string | null
      scheduled_plan_slug: string | null
      plan: unknown
    }) ?? null
  }
  if (typeof raw === 'object') {
    return raw as {
      expires_at: string | null
      scheduled_plan_slug: string | null
      plan: unknown
    }
  }
  return null
}

function parseScheduledPlanSlug(raw: string | null | undefined): PlanSlug | null {
  if (!raw || !isPlanSlug(raw)) return null
  return raw
}

/** Plano efetivo para exibição (considera expiração → Grátis). */
export function resolveEffectivePlanBadge(subscriptionRaw: unknown): { planSlug: PlanSlug; planName: string } {
  const sub = pickSubscriptionRow(subscriptionRaw)
  const parsed = parseSubscriptionPlan(sub?.plan)
  if (!parsed) {
    const g = PLAN_CATALOG.gratis
    return { planSlug: 'gratis', planName: g.name }
  }

  const scheduledPlanSlug = parseScheduledPlanSlug(sub?.scheduled_plan_slug)
  const effectiveSlug = resolveEffectiveSlug(parsed.slug, sub?.expires_at ?? null, scheduledPlanSlug)
  const catalog = PLAN_CATALOG[effectiveSlug]
  return { planSlug: effectiveSlug, planName: catalog.name }
}

export async function getBusinessSubscription(businessId: string): Promise<BusinessSubscriptionRow | null> {
  const admin = createAdminClient()
  const { data, error } = await admin
    .from('business_subscriptions')
    .select(
      `
      id,
      business_id,
      plan_id,
      starts_at,
      expires_at,
      scheduled_plan_slug,
      assigned_by,
      notes,
      plan:subscription_plans (
        slug,
        name,
        description,
        price_cents,
        limits,
        features
      )
    `,
    )
    .eq('business_id', businessId)
    .maybeSingle()

  if (error || !data) return null

  const plan = parseSubscriptionPlan(data.plan)
  if (!plan) return null

  return {
    id: data.id,
    business_id: data.business_id,
    plan_id: data.plan_id,
    starts_at: data.starts_at,
    expires_at: data.expires_at,
    assigned_by: data.assigned_by,
    notes: data.notes,
    plan,
  }
}

/** Client-safe read via RLS (no admin notes). */
export async function getCurrentBusinessSubscription(businessId: string): Promise<{
  capabilities: PlanCapabilities
  storedPlanSlug: PlanSlug
  storedPlanName: string
  startsAt: string
  expiresAt: string | null
} | null> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return null

  const { data, error } = await supabase
    .from('business_subscriptions')
    .select(
      `
      starts_at,
      expires_at,
      scheduled_plan_slug,
      plan:subscription_plans (
        slug,
        name,
        description,
        price_cents,
        limits,
        features
      )
    `,
    )
    .eq('business_id', businessId)
    .maybeSingle()

  if (error || !data?.plan) {
    const caps = defaultGratisCapabilities()
    return {
      capabilities: caps,
      storedPlanSlug: 'gratis',
      storedPlanName: caps.name,
      startsAt: new Date().toISOString(),
      expiresAt: null,
    }
  }

  const plan = parseSubscriptionPlan(data.plan)
  if (!plan) return null

  const scheduledPlanSlug = parseScheduledPlanSlug(data.scheduled_plan_slug)

  const capabilities = rowToCapabilities(
    plan.slug,
    plan.name,
    plan.description,
    plan.price_cents,
    plan.limits,
    plan.features,
    data.expires_at,
    scheduledPlanSlug,
  )

  return {
    capabilities,
    storedPlanSlug: plan.slug,
    storedPlanName: plan.name,
    startsAt: data.starts_at,
    expiresAt: data.expires_at,
  }
}

export async function getBusinessPlanCapabilities(businessId: string): Promise<PlanCapabilities> {
  const admin = createAdminClient()
  const { data } = await admin
    .from('business_subscriptions')
    .select(
      `
      expires_at,
      scheduled_plan_slug,
      plan:subscription_plans (
        slug,
        name,
        description,
        price_cents,
        limits,
        features
      )
    `,
    )
    .eq('business_id', businessId)
    .maybeSingle()

  const plan = parseSubscriptionPlan(data?.plan)
  if (!plan) return defaultGratisCapabilities()

  const scheduledPlanSlug = parseScheduledPlanSlug(data?.scheduled_plan_slug ?? null)

  const caps = rowToCapabilities(
    plan.slug,
    plan.name,
    plan.description,
    plan.price_cents,
    plan.limits,
    plan.features,
    data?.expires_at ?? null,
    scheduledPlanSlug,
  )

  return caps
}

export async function getBusinessOwnerId(businessId: string): Promise<string | null> {
  const admin = createAdminClient()
  const { data } = await admin
    .from('businesses')
    .select('user_id')
    .eq('id', businessId)
    .maybeSingle()
  return data?.user_id ?? null
}

function daysUntilExpiration(expiresAt: string): number {
  const end = new Date(expiresAt)
  const now = new Date()
  const fmt = (d: Date) =>
    new Intl.DateTimeFormat('en-CA', {
      timeZone: SAO_PAULO_TZ,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(d)

  const endDay = fmt(end)
  const nowDay = fmt(now)
  if (endDay === nowDay) return 0

  const endMs = new Date(`${endDay}T12:00:00`).getTime()
  const nowMs = new Date(`${nowDay}T12:00:00`).getTime()
  const diffDays = Math.ceil((endMs - nowMs) / (24 * 60 * 60 * 1000))
  return Math.max(0, diffDays)
}

export function buildPlanExpirationNotice(input: {
  storedPlanSlug: PlanSlug
  storedPlanName: string
  expiresAt: string | null
  effectiveSlug: PlanSlug
}): PlanExpirationNotice | null {
  if (input.effectiveSlug === 'gratis' && input.storedPlanSlug === 'gratis') return null
  if (!input.expiresAt) return null
  if (isSubscriptionExpired(input.expiresAt)) return null
  if (input.storedPlanSlug === 'gratis') return null

  const daysLeft = daysUntilExpiration(input.expiresAt)
  if (daysLeft > EXPIRATION_WARNING_DAYS) return null

  return {
    daysLeft,
    expiresAt: input.expiresAt,
    planName: input.storedPlanName,
    planSlug: input.storedPlanSlug,
    reason: 'scheduled_expiry',
  }
}

export async function getPlanExpirationNoticeForBusiness(
  businessId: string,
): Promise<PlanExpirationNotice | null> {
  const billingNotice = await getAsaasBillingNoticeForBusiness(businessId)
  if (billingNotice) return billingNotice

  const sub = await getBusinessSubscription(businessId)
  if (!sub?.plan) return null

  const caps = await getBusinessPlanCapabilities(businessId)
  return buildPlanExpirationNotice({
    storedPlanSlug: sub.plan.slug,
    storedPlanName: sub.plan.name,
    expiresAt: sub.expires_at,
    effectiveSlug: caps.slug,
  })
}

export function hasPlanFeature(caps: PlanCapabilities, feature: PlanFeatureKey): boolean {
  return caps.features[feature] === true
}

export function requirePlanFeature(
  caps: PlanCapabilities,
  feature: PlanFeatureKey,
  mode: PlanGateMode = 'create',
): { ok: true } | { error: string } {
  if (mode === 'read') return { ok: true }
  if (hasPlanFeature(caps, feature)) return { ok: true }
  return { error: 'Recurso não disponível no seu plano atual.' }
}
