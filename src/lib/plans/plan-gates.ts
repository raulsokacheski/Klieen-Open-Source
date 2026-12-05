import 'server-only'

import { createAdminClient } from '@/lib/db-client/admin'
import { createClient } from '@/lib/db-client/server'
import { PROFESSIONAL_TYPE_SECRETARIADO } from '@/lib/professional-type'
import { PLAN_MESSAGES } from './messages'
import {
  getBusinessOwnerId,
  getBusinessPlanCapabilities,
  hasPlanFeature,
} from './resolve-user-plan'
import type { PlanCapabilities, PlanFeatureKey, PlanLimitKey } from './types'

function isUnlimited(limit: number | null): boolean {
  return limit === null
}

function withinLimit(currentCount: number, limit: number | null): boolean {
  if (isUnlimited(limit)) return true
  return currentCount < (limit as number)
}

/** Conta profissionais clínicos (exclui secretariado `temp`). */
export async function countBusinessProfessionals(businessId: string): Promise<number> {
  const admin = createAdminClient()
  const { count } = await admin
    .from('business_professionals')
    .select('id', { count: 'exact', head: true })
    .eq('business_id', businessId)
    .neq('professional_type', PROFESSIONAL_TYPE_SECRETARIADO)
    .is('deleted_at', null)
  return count ?? 0
}

/** Conta apenas secretariado (`professional_type = temp`). */
export async function countBusinessSecretaries(businessId: string): Promise<number> {
  const admin = createAdminClient()
  const { count } = await admin
    .from('business_professionals')
    .select('id', { count: 'exact', head: true })
    .eq('business_id', businessId)
    .eq('professional_type', PROFESSIONAL_TYPE_SECRETARIADO)
    .is('deleted_at', null)
  return count ?? 0
}

export async function countBusinessLocations(businessId: string): Promise<number> {
  const admin = createAdminClient()
  const { count } = await admin
    .from('business_locations')
    .select('id', { count: 'exact', head: true })
    .eq('business_id', businessId)
  return count ?? 0
}

export async function canAddProfessional(businessId: string): Promise<{ ok: true } | { error: string }> {
  const caps = await getBusinessPlanCapabilities(businessId)
  const count = await countBusinessProfessionals(businessId)
  if (!withinLimit(count, caps.limits.max_professionals)) {
    return { error: PLAN_MESSAGES.scaleLimit }
  }
  // Grátis permite 1 profissional local; convites/equipe extra exigem Pro+.
  if (count === 0) return { ok: true }
  if (!hasPlanFeature(caps, 'professional_invite')) {
    return {
      error:
        'Seu plano permite apenas 1 profissional. Para cadastrar mais na equipe, faça upgrade para o Pro.',
    }
  }
  return { ok: true }
}

export async function canAddSecretary(businessId: string): Promise<{ ok: true } | { error: string }> {
  const caps = await getBusinessPlanCapabilities(businessId)
  const limit = caps.limits.max_secretaries
  if (limit === 0) {
    return { error: PLAN_MESSAGES.secretaryNotIncluded }
  }
  const count = await countBusinessSecretaries(businessId)
  if (!withinLimit(count, limit)) {
    return { error: PLAN_MESSAGES.scaleLimit }
  }
  return { ok: true }
}

export async function canAddLocation(businessId: string): Promise<{ ok: true } | { error: string }> {
  const caps = await getBusinessPlanCapabilities(businessId)
  const count = await countBusinessLocations(businessId)
  if (withinLimit(count, caps.limits.max_locations)) return { ok: true }
  return { error: PLAN_MESSAGES.scaleLimit }
}

export async function requireBusinessOwnerPlanFeature(
  businessId: string,
  feature: PlanFeatureKey,
  mode: 'read' | 'create' | 'update' = 'create',
): Promise<{ ok: true; caps: PlanCapabilities } | { error: string }> {
  const caps = await getBusinessPlanCapabilities(businessId)
  if (mode === 'read') return { ok: true, caps }
  if (hasPlanFeature(caps, feature)) return { ok: true, caps }
  if (mode === 'update') return { error: PLAN_MESSAGES.moduleUpdate }
  return { error: PLAN_MESSAGES.moduleCreate }
}

export async function requireCurrentBusinessPlanFeature(
  businessId: string,
  feature: PlanFeatureKey,
  mode: 'read' | 'create' | 'update' = 'create',
): Promise<{ ok: true; caps: PlanCapabilities } | { error: string }> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Sessão expirada.' }

  const ownerId = await getBusinessOwnerId(businessId)
  if (!ownerId || ownerId !== user.id) return { error: 'Sem permissão.' }

  const caps = await getBusinessPlanCapabilities(businessId)
  if (mode === 'read') return { ok: true, caps }
  if (hasPlanFeature(caps, feature)) return { ok: true, caps }
  if (mode === 'update') return { error: PLAN_MESSAGES.moduleUpdate }
  return { error: PLAN_MESSAGES.moduleCreate }
}

export async function businessOwnerHasFeature(
  businessId: string,
  feature: PlanFeatureKey,
): Promise<boolean> {
  const caps = await getBusinessPlanCapabilities(businessId)
  return hasPlanFeature(caps, feature)
}

export async function getLimitForBusiness(
  businessId: string,
  key: PlanLimitKey,
): Promise<number | null> {
  const caps = await getBusinessPlanCapabilities(businessId)
  return caps.limits[key]
}

export { getBusinessOwnerId }
