import Image from 'next/image'
import { ExternalLink, Globe } from 'lucide-react'
import {
  DashboardPageHeader,
  DashboardPageHeaderAvatar,
} from '@/components/dashboard/shared/DashboardPageHeader'
import type { PublicPageTemplate } from '@/lib/actions/business'
import { ProfilePublicLinkBar } from './ProfilePublicLinkBar'
import { SidebarPlanTierHint } from '@/components/plans/SidebarPlanTierHint'
import type { ProfileBusiness } from './profileFormShared'
import { landingHasAnyActiveLogo } from '@/lib/landing-logo-display'
import { normalizeLogoLayout } from '@/lib/logo-layout'

interface LandingPreview {
  landing_header_logo_url?: string | null
  landing_header_logo_enabled?: boolean
  landing_hero_logo_url?: string | null
  landing_hero_logo_enabled?: boolean
  hero_kicker?: string | null
  hero_tagline?: string | null
}

function resolveLogoUrl(
  template: PublicPageTemplate,
  business: ProfileBusiness,
  landing: LandingPreview | null,
): string | null {
  if (template === 'landing') {
    const hasAnyLogo = landingHasAnyActiveLogo({
      headerEnabled: landing?.landing_header_logo_enabled !== false,
      headerLogoUrl: landing?.landing_header_logo_url,
      heroEnabled: landing?.landing_hero_logo_enabled !== false,
      heroLogoUrl: landing?.landing_hero_logo_url,
    })
    if (
      landing?.landing_header_logo_enabled !== false &&
      landing?.landing_header_logo_url?.trim()
    ) {
      return landing.landing_header_logo_url.trim()
    }
    if (!hasAnyLogo && business.avatar_url?.trim()) {
      return business.avatar_url.trim()
    }
    return null
  }
  return business.avatar_url
}

function resolveSubtitle(
  template: PublicPageTemplate,
  business: ProfileBusiness,
  landing: LandingPreview | null,
): string | null {
  if (template === 'landing') {
    return (
      landing?.hero_tagline?.trim() ||
      landing?.hero_kicker?.trim() ||
      business.description?.trim() ||
      null
    )
  }
  return business.description?.trim() || null
}

function ProfileHeaderAvatar({
  logoUrl,
  businessName,
  template,
  avatarLayout,
}: {
  logoUrl: string | null
  businessName: string
  template: PublicPageTemplate
  avatarLayout: 'square' | 'horizontal'
}) {
  if (logoUrl) {
    const isHorizontal = template !== 'landing' && avatarLayout === 'horizontal'
    return (
      <div
        className={[
          'relative shrink-0 overflow-hidden rounded-2xl bg-white ring-2 ring-primary/15',
          isHorizontal ? 'h-12 w-[5.5rem] sm:h-14 sm:w-28' : 'h-14 w-14',
        ].join(' ')}
        aria-hidden
      >
        <Image
          src={logoUrl}
          alt=""
          fill
          className="object-contain p-1"
          unoptimized
        />
      </div>
    )
  }

  const initial = businessName.trim().charAt(0).toUpperCase() || 'K'

  return (
    <DashboardPageHeaderAvatar tone="primary" size={56}>
      {initial !== 'K' ? initial : <Globe className="h-6 w-6" aria-hidden />}
    </DashboardPageHeaderAvatar>
  )
}

export function ProfilePageHeader({
  business,
  template,
  landing,
  publicUrl,
  slug,
  canLandingCustomize = true,
}: {
  business: ProfileBusiness
  template: PublicPageTemplate
  landing: LandingPreview | null
  publicUrl: string
  slug: string
  canLandingCustomize?: boolean
}) {
  const templateLabel =
    template === 'landing' ? 'Site completo (landing)' : 'Agenda simplificada'
  const logoUrl = resolveLogoUrl(template, business, landing)
  const subtitle = resolveSubtitle(template, business, landing)

  return (
    <div className="space-y-4 px-1 sm:space-y-5 lg:px-0">
      <DashboardPageHeader
        avatar={
          <ProfileHeaderAvatar
            logoUrl={logoUrl}
            businessName={business.name}
            template={template}
            avatarLayout={normalizeLogoLayout(business.avatar_layout)}
          />
        }
        title={
          <span className="inline-flex flex-wrap items-center gap-2">
            Página pública
            {!canLandingCustomize ? <SidebarPlanTierHint label="Pro" inline /> : null}
          </span>
        }
        accent={subtitle ?? 'Identidade, contato e aparência do link de agendamento'}
        meta={`${business.name} · ${templateLabel}`}
        actions={
          <a
            href={publicUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary shadow-sm transition-colors hover:bg-primary/90 active:scale-[0.99] sm:w-auto"
          >
            <ExternalLink className="h-4 w-4 shrink-0" aria-hidden />
            Abrir página ao vivo
          </a>
        }
      />

      <ProfilePublicLinkBar slug={slug} publicUrl={publicUrl} />
    </div>
  )
}
