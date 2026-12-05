import 'server-only'

import { revalidateTag } from 'next/cache'

import { createAdminClient } from '@/lib/db-client/admin'
import {
  applyAsaasBillingDowngradeIfNeeded,
  applyScheduledPlanDowngradeIfNeeded,
} from '@/lib/billing/asaas/lifecycle'
import { applyAdminAssignedPlanExpiryIfNeeded } from '@/lib/plans/admin-plan-expiry'

export type SubscriptionMaintenanceResult = {
  asaasDowngrade: boolean
  scheduledDowngrade: boolean
  adminExpiry: boolean
}

export type SubscriptionMaintenanceCronResult = {
  scanned: number
  changed: number
  errors: number
  byAction: {
    asaasDowngrade: number
    scheduledDowngrade: number
    adminExpiry: number
  }
}

/** Downgrades de assinatura vencidos — mesma ordem que existia no layout. */
export async function applySubscriptionMaintenanceForBusiness(
  businessId: string,
): Promise<SubscriptionMaintenanceResult> {
  const asaasDowngrade = await applyAsaasBillingDowngradeIfNeeded(businessId)
  const scheduledDowngrade = await applyScheduledPlanDowngradeIfNeeded(businessId)
  const adminExpiry = await applyAdminAssignedPlanExpiryIfNeeded(businessId)

  const changed = asaasDowngrade || scheduledDowngrade || adminExpiry
  if (changed) {
    revalidateTag(`plan-${businessId}`, 'max')
    revalidateTag(`nav-counts-${businessId}`, 'max')
  }

  return { asaasDowngrade, scheduledDowngrade, adminExpiry }
}

/** Negócios do dono — uso no login (após MFA, se houver). */
export async function applySubscriptionMaintenanceForUser(
  userId: string,
): Promise<void> {
  const admin = createAdminClient()
  const { data: businesses, error } = await admin
    .from('businesses')
    .select('id')
    .eq('user_id', userId)

  if (error) {
    console.error('[subscription-maintenance] list businesses failed:', error.message)
    return
  }

  for (const row of businesses ?? []) {
    try {
      await applySubscriptionMaintenanceForBusiness(row.id)
    } catch (err) {
      const message = err instanceof Error ? err.message : 'unknown'
      console.error('[subscription-maintenance] user', userId, row.id, message)
    }
  }
}

async function listMaintenanceCandidateBusinessIds(): Promise<string[]> {
  const admin = createAdminClient()
  const now = new Date().toISOString()

  const { data: expiredRows } = await admin
    .from('business_subscriptions')
    .select('business_id')
    .not('expires_at', 'is', null)
    .lte('expires_at', now)

  const ids = new Set<string>()
  for (const row of expiredRows ?? []) ids.add(row.business_id)
  return [...ids]
}

/** Cron: varre assinaturas com expires_at vencido. */
export async function runSubscriptionMaintenanceCron(): Promise<SubscriptionMaintenanceCronResult> {
  const candidateIds = await listMaintenanceCandidateBusinessIds()

  const result: SubscriptionMaintenanceCronResult = {
    scanned: candidateIds.length,
    changed: 0,
    errors: 0,
    byAction: {
      asaasDowngrade: 0,
      scheduledDowngrade: 0,
      adminExpiry: 0,
    },
  }

  if (candidateIds.length === 0) return result

  for (const businessId of candidateIds) {
    try {
      const row = await applySubscriptionMaintenanceForBusiness(businessId)
      const changed = row.asaasDowngrade || row.scheduledDowngrade || row.adminExpiry
      if (changed) result.changed++
      if (row.asaasDowngrade) result.byAction.asaasDowngrade++
      if (row.scheduledDowngrade) result.byAction.scheduledDowngrade++
      if (row.adminExpiry) result.byAction.adminExpiry++
    } catch (err) {
      result.errors++
      const message = err instanceof Error ? err.message : 'unknown'
      console.error('[subscription-maintenance/cron]', businessId, message)
    }
  }

  return result
}
