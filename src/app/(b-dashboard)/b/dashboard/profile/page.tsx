import { redirect } from 'next/navigation'
import { getAdminUser, shouldShowAdminPanelNavLink } from '@/lib/admin-auth'
import { getBDashboardOwnerBusiness } from '@/lib/secretariado/b-dashboard-page'
import { createClient } from '@/lib/db-client/server'
import { getOrInitLandingSettings } from '@/lib/actions/landingPage'
import { listLandingGallery } from '@/lib/actions/landingGallery'
import { listLandingVideos } from '@/lib/actions/landingVideos'
import type { PublicPageTemplate } from '@/lib/actions/business'
import { GeneralProfileSection } from './GeneralProfileSection'
import { AgendaProfileForm } from './AgendaProfileForm'
import { LandingProfilePanel } from './LandingProfilePanel'
import { ProfileMobileNav } from './ProfileMobileNav'
import { ProfilePageHeader } from './ProfilePageHeader'
import { DashboardPageContainer } from '@/components/dashboard/DashboardPageContainer'
import { BSetupWizardStepBannerGate } from '@/components/dashboard/b-setup-wizard/BSetupWizardStepBannerGate'
import { getPublicBookingUrl } from '@/lib/klieen-public-qr'
import { withLandingTextDefaults } from '@/lib/landing-texts'
import { onlyPublicBookableServices } from '@/lib/booking/public-bookable-service'
import { getBusinessServiceIdsLinkedToProfessionals } from '@/lib/booking/services-linked-to-professionals'
import { getBusinessPlanCapabilities, hasPlanFeature } from '@/lib/plans/resolve-user-plan'
import { isSimplifiedPublicPageEnabled } from '@/lib/platform/platform-settings'
import { PlanUpgradeNotice } from '@/components/plans/PlanUpgradeNotice'
import { PlanReadOnlyBanner } from '@/components/plans/PlanReadOnlyBanner'
import { Wrench } from 'lucide-react'
import {
  normalizeLandingSection,
  resolveProfileTab,
  type ProfileTab,
} from './profileTabUtils'
import type { ProfileBusiness } from './profileFormShared'

export const metadata = { title: 'Página pública — KLIEEN' }

type SearchParams = Promise<{ tab?: string; section?: string }>

export default async function BProfilePage({
  searchParams,
}: {
  searchParams?: SearchParams
}) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const platformAdmin = await getAdminUser(user.id)
  const showAdminMediaMeta = shouldShowAdminPanelNavLink(platformAdmin)

  const business = await getBDashboardOwnerBusiness()
  if (!business) redirect('/home/register-business')

  const template = ((business as { public_page_template?: PublicPageTemplate })
    .public_page_template ?? 'agenda') as PublicPageTemplate

  const params = (await searchParams) ?? {}
  const tab: ProfileTab = resolveProfileTab(params.tab)
  const landingSection = normalizeLandingSection(params.section)

  if (params.tab === 'conteudo' || params.tab === 'estilo') {
    redirect('/b/dashboard/profile?tab=geral')
  }
  if (params.tab === 'agenda' && template === 'landing') {
    redirect('/b/dashboard/profile?tab=site&section=aparencia')
  }
  if (params.tab === 'site' && template === 'agenda') {
    redirect('/b/dashboard/profile?tab=agenda')
  }

  // Trava global (admin): quando a página simplificada está desativada, ocultamos
  // a edição da "Agenda" — o cliente não tem acesso a essa página enquanto isso.
  const simplifiedEnabled = await isSimplifiedPublicPageEnabled()

  const publicUrl = getPublicBookingUrl(business.slug, process.env.NEXT_PUBLIC_APP_URL)
  const profileBusiness = business as ProfileBusiness

  const planCaps = await getBusinessPlanCapabilities(business.id)
  const canLandingCustomize = hasPlanFeature(planCaps, 'landing_customization')

  let landingPreview: {
    landing_header_logo_url?: string | null
    landing_header_logo_enabled?: boolean
    landing_hero_logo_url?: string | null
    landing_hero_logo_enabled?: boolean
    hero_kicker?: string | null
    hero_tagline?: string | null
  } | null = null

  let landingPanel: React.ReactNode = null

  if (tab === 'site' && template === 'landing') {
    if (!canLandingCustomize) {
      landingPanel = (
        <PlanUpgradeNotice
          title="Landing personalizada disponível no plano Pro"
          description="Personalize cores, textos, galeria e vídeos da sua página institucional. No plano atual, use o layout Agenda simplificado."
          motivo="landing"
        />
      )
    } else {
    const settingsResult = await getOrInitLandingSettings()

    if ('error' in settingsResult) {
      landingPanel = (
        <div className="rounded-3xl border border-outline-variant/40 bg-surface-container-lowest p-4 sm:p-6">
          <p className="text-sm text-error">{settingsResult.error}</p>
        </div>
      )
    } else {
      const { settings } = settingsResult
      const [{ count: activeUnitsCount }, galleryResult, videosResult, linkedServiceIds, servicesRes] =
        await Promise.all([
          supabase
            .from('business_locations')
            .select('id', { count: 'exact', head: true })
            .eq('business_id', business.id)
            .eq('is_active', true),
          listLandingGallery(),
          listLandingVideos(),
          getBusinessServiceIdsLinkedToProfessionals(supabase, business.id),
          onlyPublicBookableServices(
            supabase.from('business_services').select('id').eq('business_id', business.id),
          ),
        ])
      const hasUnits = (activeUnitsCount ?? 0) > 0
      const hasServices = (servicesRes.data ?? []).some((row) =>
        linkedServiceIds.has(String(row.id)),
      )
      const effectiveSettings = withLandingTextDefaults(settings, { hasUnits })

      landingPreview = {
        landing_header_logo_url: effectiveSettings.landing_header_logo_url,
        landing_header_logo_enabled: effectiveSettings.landing_header_logo_enabled,
        landing_hero_logo_url: effectiveSettings.landing_hero_logo_url,
        landing_hero_logo_enabled: effectiveSettings.landing_hero_logo_enabled,
        hero_kicker: effectiveSettings.hero_kicker,
        hero_tagline: effectiveSettings.hero_tagline,
      }

      const galleryItems = 'error' in galleryResult ? [] : galleryResult.items
      const videoItems = 'error' in videosResult ? [] : videosResult.items
      landingPanel = (
        <LandingProfilePanel
          section={landingSection}
          userId={user.id}
          settings={settings}
          galleryItems={galleryItems}
          videoItems={videoItems}
          hasUnits={hasUnits}
          hasServices={hasServices}
          showAdminMediaMeta={showAdminMediaMeta}
        />
      )
    }
    }
  } else if (template === 'landing') {
    const settingsResult = await getOrInitLandingSettings()
    if (!('error' in settingsResult)) {
      const { settings } = settingsResult
      const { count: activeUnitsCount } = await supabase
        .from('business_locations')
        .select('id', { count: 'exact', head: true })
        .eq('business_id', business.id)
        .eq('is_active', true)
      const effectiveSettings = withLandingTextDefaults(settings, {
        hasUnits: (activeUnitsCount ?? 0) > 0,
      })
      landingPreview = {
        landing_header_logo_url: effectiveSettings.landing_header_logo_url,
        landing_header_logo_enabled: effectiveSettings.landing_header_logo_enabled,
        landing_hero_logo_url: effectiveSettings.landing_hero_logo_url,
        landing_hero_logo_enabled: effectiveSettings.landing_hero_logo_enabled,
        hero_kicker: effectiveSettings.hero_kicker,
        hero_tagline: effectiveSettings.hero_tagline,
      }
    }
  }

  return (
    <DashboardPageContainer className="min-w-0 gap-6 pb-4 max-lg:-mx-4 max-lg:w-[calc(100%+2rem)]">
      <BSetupWizardStepBannerGate />
      <ProfilePageHeader
        business={profileBusiness}
        template={template}
        landing={landingPreview}
        publicUrl={publicUrl}
        slug={business.slug}
        canLandingCustomize={canLandingCustomize}
      />

      <div className="min-w-0 space-y-5 px-1 lg:px-0">
        <ProfileMobileNav
          activeTab={tab}
          activeSection={landingSection}
          template={template}
          canLandingCustomize={canLandingCustomize}
          simplifiedEnabled={simplifiedEnabled}
        />
        {tab === 'geral' && (
          <>
            {!canLandingCustomize && template === 'landing' ? (
              <PlanReadOnlyBanner
                title="Landing em modo somente leitura"
                description="Seu plano atual não permite editar a landing. A página pública continua no ar com a última configuração salva."
                motivo="landing"
              />
            ) : null}
            <GeneralProfileSection business={profileBusiness} template={template} canLandingCustomize={canLandingCustomize} />
          </>
        )}
        {tab === 'agenda' &&
          template === 'agenda' &&
          (simplifiedEnabled ? (
            <AgendaProfileForm business={profileBusiness} />
          ) : (
            <div className="rounded-3xl border border-outline-variant/40 bg-surface-container-lowest p-6 text-center sm:p-8">
              <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                <Wrench className="h-5 w-5" />
              </div>
              <h2 className="text-base font-bold text-on-surface">
                Página de agendamento em atualização
              </h2>
              <p className="mx-auto mt-1.5 max-w-md text-sm text-on-surface-variant">
                Estamos preparando uma nova página pública. Enquanto isso, seu link leva os
                clientes direto para a marcação de horário. A personalização volta a ficar
                disponível em breve.
              </p>
            </div>
          ))}
        {tab === 'site' && template === 'landing' && landingPanel}
      </div>
    </DashboardPageContainer>
  )
}
