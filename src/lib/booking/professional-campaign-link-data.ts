import { getProfessionals } from '@/lib/actions/professionals'
import type { CampaignLinkMatrix } from '@/lib/booking/campaign-link-matrix'
import { loadCampaignLinkMatrix } from '@/lib/booking/load-campaign-link-matrix'
import { getPDashboardScope } from '@/lib/dashboard/p-dashboard-scope'
import { resolvePublicSiteOrigin } from '@/lib/site-url'

export type ProfessionalCampaignLinkContext = {
  businessSlug: string
  scheduleOrigin: string
  matrix: CampaignLinkMatrix
}

export async function loadProfessionalCampaignLinkContext(): Promise<ProfessionalCampaignLinkContext | null> {
  const scope = await getPDashboardScope()
  if (!scope) return null

  const businessId = scope.businessId
  const businessSlug = scope.ownedBusiness?.slug ?? scope.linkedProf!.businessSlug
  const scheduleOrigin = resolvePublicSiteOrigin()

  const professionalIds = scope.professionalId
    ? [scope.professionalId]
    : (await getProfessionals()).map((p) => p.id)

  const matrix = await loadCampaignLinkMatrix(businessId, { professionalIds })

  return {
    businessSlug,
    scheduleOrigin,
    matrix,
  }
}
