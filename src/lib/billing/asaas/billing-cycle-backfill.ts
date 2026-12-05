import 'server-only'

import { createAdminClient } from '@/lib/db-client/admin'
import { getAsaasConfig, getSubscriptionBillingPeriod } from '@/lib/billing/asaas/client'
import { resolveBillingCycleFieldsForSubscriptionPayment } from '@/lib/billing/asaas/billing-cycle-anchor'

export type BillingCycleBackfillResult = {
  scanned: number
  updated: number
  skipped: number
  errors: string[]
}

/**
 * Preenche billing_cycle_start/end a partir do Asaas para assinaturas ativas sem âncora.
 * Uso manual no DEV após migration 306.
 */
export async function backfillBillingCycleAnchors(): Promise<BillingCycleBackfillResult> {
  if (!getAsaasConfig()) {
    return { scanned: 0, updated: 0, skipped: 0, errors: ['Asaas não configurado.'] }
  }

  const admin = createAdminClient()
  const { data: rows, error } = await admin
    .from('business_subscriptions')
    .select(
      `
      business_id,
      asaas_subscription_id,
      billing_cycle_start,
      billing_cycle_end,
      plan:subscription_plans ( slug )
    `,
    )
    .not('asaas_subscription_id', 'is', null)

  if (error) {
    return { scanned: 0, updated: 0, skipped: 0, errors: [error.message] }
  }

  let updated = 0
  let skipped = 0
  const errors: string[] = []

  for (const row of rows ?? []) {
    const rawPlan = row.plan as { slug: string } | { slug: string }[] | null | undefined
    const planRow = Array.isArray(rawPlan) ? rawPlan[0] : rawPlan
    if (!planRow?.slug || planRow.slug === 'gratis') {
      skipped += 1
      continue
    }

    if (row.billing_cycle_start && row.billing_cycle_end) {
      skipped += 1
      continue
    }

    const subscriptionId = row.asaas_subscription_id?.trim()
    if (!subscriptionId) {
      skipped += 1
      continue
    }

    try {
      const fields = await resolveBillingCycleFieldsForSubscriptionPayment(subscriptionId)
      if (!fields.billing_cycle_end) {
        const period = await getSubscriptionBillingPeriod(subscriptionId)
        if (!period) {
          skipped += 1
          continue
        }
        fields.billing_cycle_start = period.cycleStart
        fields.billing_cycle_end = period.cycleEnd
      }

      const { error: updateError } = await admin
        .from('business_subscriptions')
        .update({
          billing_cycle_start: fields.billing_cycle_start,
          billing_cycle_end: fields.billing_cycle_end,
          updated_at: new Date().toISOString(),
        })
        .eq('business_id', row.business_id)

      if (updateError) {
        errors.push(`${row.business_id}: ${updateError.message}`)
      } else {
        updated += 1
      }
    } catch (err) {
      errors.push(`${row.business_id}: ${err instanceof Error ? err.message : 'erro desconhecido'}`)
    }
  }

  return {
    scanned: rows?.length ?? 0,
    updated,
    skipped,
    errors,
  }
}
