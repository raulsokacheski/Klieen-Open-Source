import 'server-only'

import { createClient } from '@/lib/db-client/server'
import { getAccountBusinessContext } from '@/lib/actions/account-context'
import { getPlanExpirationNoticeForBusiness } from '@/lib/plans/resolve-user-plan'
import { PlanExpirationBanner } from '@/components/plans/PlanExpirationBanner'

/** Banner de expiração — só para dono do negócio ativo (não profissional linked). */
export async function PlanExpirationBannerGate() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return null

  const accountCtx = await getAccountBusinessContext()
  if (accountCtx.actingAsLinked || (accountCtx.isLinkedProfessional && !accountCtx.ownedBusiness)) {
    return null
  }

  const businessId = accountCtx.currentBusinessId
  if (!businessId) return null

  const isOwned = accountCtx.allBusinesses.some((b) => b.id === businessId && b.isOwned)
  if (!isOwned) return null

  const notice = await getPlanExpirationNoticeForBusiness(businessId)
  if (!notice) return null

  return <PlanExpirationBanner notice={notice} />
}
