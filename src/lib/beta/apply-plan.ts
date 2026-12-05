import 'server-only'

import { revalidatePath } from 'next/cache'
import { createAdminClient } from '@/lib/db-client/admin'
import { upsertBusinessPlanFromAdmin } from '@/lib/plans/upsert-business-plan-admin'
import type { RedeemedBetaCode } from '@/lib/beta/types'

export async function applyBetaCodePlanToBusiness(
  businessId: string,
  redeemed: RedeemedBetaCode,
): Promise<boolean> {
  const ok = await upsertBusinessPlanFromAdmin({
    businessId,
    planSlug: redeemed.plan_slug,
    expiresAt: redeemed.plan_expires_at,
    assignedBy: null,
    notes: `beta_code:${redeemed.code}`,
  })

  if (!ok) return false

  const supabase = createAdminClient()
  const { error } = await supabase
    .from('beta_access_codes')
    .update({
      redeemed_business_id: businessId,
      updated_at: new Date().toISOString(),
    })
    .eq('id', redeemed.id)
    .is('redeemed_business_id', null)

  if (!error) {
    revalidatePath('/settings/plano')
    revalidatePath('/planos')
  }

  return !error
}

export async function applyPendingBetaPlanForUser(
  userId: string,
  businessId: string,
): Promise<boolean> {
  const { getPendingBetaCodeForUser } = await import('@/lib/beta/redeem')
  const pending = await getPendingBetaCodeForUser(userId)
  if (!pending) return false
  return applyBetaCodePlanToBusiness(businessId, pending)
}
