import 'server-only'

import { createAdminClient } from '@/lib/db-client/admin'
import { isPlanSlug } from '@/lib/plans/catalog'
import type { PlanSlug } from '@/lib/plans/types'

export type UpsertBusinessPlanParams = {
  businessId: string
  planSlug: PlanSlug
  expiresAt?: string | null
  assignedBy?: string | null
  notes?: string | null
}

/** Atribui ou atualiza plano de um negócio (admin manual ou código beta). */
export async function upsertBusinessPlanFromAdmin(
  params: UpsertBusinessPlanParams,
): Promise<boolean> {
  const { businessId, planSlug, expiresAt = null, assignedBy = null, notes = null } = params
  if (!isPlanSlug(planSlug)) return false

  const supabase = createAdminClient()

  const { data: planRow, error: planErr } = await supabase
    .from('subscription_plans')
    .select('id')
    .eq('slug', planSlug)
    .eq('is_active', true)
    .single()

  if (planErr || !planRow) return false

  const { data: existing } = await supabase
    .from('business_subscriptions')
    .select('id')
    .eq('business_id', businessId)
    .maybeSingle()

  const payload = {
    business_id: businessId,
    plan_id: planRow.id,
    expires_at: planSlug === 'gratis' ? null : expiresAt,
    assigned_by: assignedBy,
    notes,
    updated_at: new Date().toISOString(),
    asaas_billing_cancelled_at: null,
    asaas_overdue_at: null,
    asaas_pending_checkout_at: null,
    ...(planSlug === 'gratis'
      ? {
          asaas_subscription_id: null,
          asaas_customer_id: null,
          asaas_checkout_plan_slug: null,
          asaas_checkout_payment_method: null,
          scheduled_plan_slug: null,
          scheduled_plan_change_at: null,
          billing_cycle_start: null,
          billing_cycle_end: null,
          expires_at: null,
        }
      : {}),
  }

  const { error: upsertErr } = existing
    ? await supabase.from('business_subscriptions').update(payload).eq('business_id', businessId)
    : await supabase.from('business_subscriptions').insert({
        ...payload,
        starts_at: new Date().toISOString(),
      })

  return !upsertErr
}
