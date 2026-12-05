import 'server-only'

import {
  canAddLocation,
  canAddProfessional,
  canAddSecretary,
  countBusinessLocations,
  countBusinessProfessionals,
  countBusinessSecretaries,
  getLimitForBusiness,
} from './plan-gates'
import type { PlanResourceAddGate, PlanResourceUsage } from './types'

function buildUsage(used: number, limit: number | null): PlanResourceUsage {
  if (limit === null) {
    return { used, limit: null, remaining: null, isAtLimit: false }
  }
  const remaining = Math.max(0, limit - used)
  return { used, limit, remaining, isAtLimit: used >= limit }
}

function buildAddGate(used: number, limit: number | null, gate: { ok: true } | { error: string }): PlanResourceAddGate {
  const usage = buildUsage(used, limit)
  const canAdd = 'ok' in gate
  return {
    ...usage,
    canAdd,
    blockedMessage: canAdd ? null : gate.error,
  }
}

export async function getBusinessLocationsAddGate(businessId: string): Promise<PlanResourceAddGate> {
  const [used, limit, gate] = await Promise.all([
    countBusinessLocations(businessId),
    getLimitForBusiness(businessId, 'max_locations'),
    canAddLocation(businessId),
  ])
  return buildAddGate(used, limit, gate)
}

export async function getBusinessProfessionalsAddGate(businessId: string): Promise<PlanResourceAddGate> {
  const [used, limit, gate] = await Promise.all([
    countBusinessProfessionals(businessId),
    getLimitForBusiness(businessId, 'max_professionals'),
    canAddProfessional(businessId),
  ])
  return buildAddGate(used, limit, gate)
}

export async function getBusinessSecretariesAddGate(businessId: string): Promise<PlanResourceAddGate> {
  const [used, limit, gate] = await Promise.all([
    countBusinessSecretaries(businessId),
    getLimitForBusiness(businessId, 'max_secretaries'),
    canAddSecretary(businessId),
  ])
  return buildAddGate(used, limit, gate)
}

/** @deprecated Prefer getBusinessLocationsAddGate */
export async function getBusinessLocationsUsage(businessId: string): Promise<PlanResourceUsage> {
  const gate = await getBusinessLocationsAddGate(businessId)
  return gate
}

/** @deprecated Prefer getBusinessProfessionalsAddGate */
export async function getBusinessProfessionalsUsage(businessId: string): Promise<PlanResourceUsage> {
  const gate = await getBusinessProfessionalsAddGate(businessId)
  return gate
}
