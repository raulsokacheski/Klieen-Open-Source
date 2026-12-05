import { redirect } from 'next/navigation'
import { Link2 } from 'lucide-react'
import { getBDashboardOwnerBusiness } from '@/lib/secretariado/b-dashboard-page'
import type { PublicPageTemplate } from '@/lib/actions/business'
import { CampaignLinkGenerator } from '../CampaignLinkGenerator'
import { ProfileMobileNav } from '../ProfileMobileNav'
import { DashboardPageContainer } from '@/components/dashboard/DashboardPageContainer'
import { BSetupWizardStepBannerGate } from '@/components/dashboard/b-setup-wizard/BSetupWizardStepBannerGate'
import { DashboardPageHeader } from '@/components/dashboard/shared/DashboardPageHeader'
import { loadCampaignLinkMatrix } from '@/lib/booking/load-campaign-link-matrix'
import { getBusinessPlanCapabilities, hasPlanFeature } from '@/lib/plans/resolve-user-plan'
import { resolvePublicSiteOrigin } from '@/lib/site-url'

export const metadata = { title: 'Link de campanha — KLIEEN' }

export default async function CampaignLinkPage() {
  const business = await getBDashboardOwnerBusiness()
  if (!business) redirect('/home/register-business')

  const template = ((business as { public_page_template?: PublicPageTemplate })
    .public_page_template ?? 'agenda') as PublicPageTemplate

  const scheduleOrigin = resolvePublicSiteOrigin()

  const [campaignMatrix, planCaps] = await Promise.all([
    loadCampaignLinkMatrix(business.id),
    getBusinessPlanCapabilities(business.id),
  ])
  const canLandingCustomize = hasPlanFeature(planCaps, 'landing_customization')

  return (
    <DashboardPageContainer className="min-w-0 gap-6 pb-4 max-lg:-mx-4 max-lg:w-[calc(100%+2rem)]">
      <BSetupWizardStepBannerGate />

      <div className="space-y-5 px-1 lg:px-0">
        <ProfileMobileNav
          activeTab="geral"
          activeSection="aparencia"
          template={template}
          canLandingCustomize={canLandingCustomize}
        />

        <DashboardPageHeader
          avatar={
            <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary ring-2 ring-primary/15">
              <Link2 className="h-6 w-6" aria-hidden />
            </span>
          }
          title="Link de campanha"
          accent="Gere links com profissional, unidade, serviço ou data já selecionados para divulgação."
          meta={business.name}
        />

        <CampaignLinkGenerator
          slug={business.slug}
          scheduleOrigin={scheduleOrigin}
          matrix={campaignMatrix}
        />
      </div>
    </DashboardPageContainer>
  )
}
