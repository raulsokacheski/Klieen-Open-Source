import type { CSSProperties } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import type {
  LandingHeaderCtaAnimationId,
  LandingSectionEnabled,
} from '@/lib/landing-types'
import type { LandingBrandDisplay } from '@/lib/landing-logo-display'
import { LandingLogoImage } from './LandingLogo'
import { LandingHeaderMobileMenu } from './LandingHeaderMobileMenu'
import { getVisibleLandingPublicNavItems } from './landingPublicNav'

interface Props {
  slug: string
  businessName: string
  brandDisplay: LandingBrandDisplay
  hasGallery: boolean
  hasVideo: boolean
  hasProfessionals: boolean
  sectionEnabled: LandingSectionEnabled
  menuTexts: {
    sobre: string
    unidades: string
    galeria: string
    video: string
    colecoes: string
    profissionais: string
  }
  headerCtaLabel: string
  mobileMenuTitle: string
  headerCtaAnimation: LandingHeaderCtaAnimationId
  /** Vars `--lp-header-*` repassadas ao menu em portal (`document.body`). */
  landingPortalHeaderVars: CSSProperties
}

export function LandingHeader({
  slug,
  businessName,
  brandDisplay,
  hasGallery,
  hasVideo,
  hasProfessionals,
  sectionEnabled,
  menuTexts,
  headerCtaLabel,
  mobileMenuTitle,
  headerCtaAnimation,
  landingPortalHeaderVars,
}: Props) {
  const visibleItems = getVisibleLandingPublicNavItems(
    sectionEnabled,
    menuTexts,
    hasGallery,
    hasVideo,
    hasProfessionals,
  )
  const headerCtaText = headerCtaLabel.trim()
  const mobileMenuText = mobileMenuTitle.trim()

  const headerCtaAnimClass =
    headerCtaAnimation !== 'none' ? `lp-btn-header-cta--${headerCtaAnimation}` : ''

  return (
    <header
      className="sticky top-0 z-30 shadow-sm pt-[env(safe-area-inset-top,0px)]"
      style={{
        /* Fundo opaco — sem backdrop-blur (borrava texto/conteúdo em vários navegadores). */
        background: 'var(--lp-header-bg)',
        borderBottom:
          '1px solid color-mix(in srgb, var(--lp-header-text) 12%, transparent)',
      }}
    >
      <div className="lp-container flex min-w-0 items-center justify-between gap-2 py-3 sm:gap-3 sm:py-4 md:gap-4">
        <Link
          href="#hero"
          className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden sm:gap-3 md:flex-none"
          aria-label={businessName}
        >
          {brandDisplay.mode === 'logo' && brandDisplay.url ? (
            <LandingLogoImage
              src={brandDisplay.url}
              alt={businessName}
              layout={brandDisplay.layout}
              variant="header"
            />
          ) : brandDisplay.mode === 'avatar' && brandDisplay.url ? (
            <Image
              src={brandDisplay.url}
              alt={businessName}
              width={44}
              height={44}
              className="rounded-2xl object-cover w-11 h-11"
              unoptimized
            />
          ) : brandDisplay.mode === 'initials' ? (
            <div
              className="w-11 h-11 rounded-2xl flex items-center justify-center font-bold text-sm"
              style={{
                background: 'var(--lp-header-cta-bg)',
                color: 'var(--lp-header-cta-text)',
              }}
            >
              {businessName.slice(0, 2).toUpperCase()}
            </div>
          ) : null}
          <span
            className="min-w-0 truncate flex items-center lp-display text-base font-semibold leading-tight sm:text-lg"
            style={{ color: 'var(--lp-header-text)' }}
          >
            {businessName}
          </span>
        </Link>

        {visibleItems.length > 0 && (
          <nav className="hidden md:flex flex-1 justify-center items-center gap-1.5 min-w-0">
            {visibleItems.map((item) => (
              <a
                key={item.key}
                href={item.href}
                className="px-3 py-2 rounded-full text-sm font-semibold transition-colors hover:bg-[color-mix(in_srgb,var(--lp-header-text)_10%,transparent)]"
                style={{ color: 'var(--lp-header-text)' }}
              >
                {item.label}
              </a>
            ))}
          </nav>
        )}

        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          <LandingHeaderMobileMenu
            slug={slug}
            visibleItems={visibleItems.map((i) => ({
              key: i.key,
              label: i.label,
              href: i.href,
            }))}
            menuTitle={mobileMenuText}
            ctaLabel={headerCtaText}
            headerCtaAnimation={headerCtaAnimClass}
            landingPortalHeaderVars={landingPortalHeaderVars}
          />
          {headerCtaText ? (
            <Link
              href={`/${slug}/schedule`}
              className={[
                'lp-btn lp-btn-header-cta hidden shrink-0 cursor-pointer md:inline-flex',
                headerCtaAnimClass,
              ]
                .filter(Boolean)
                .join(' ')}
            >
              {headerCtaText}
            </Link>
          ) : null}
        </div>
      </div>
    </header>
  )
}
