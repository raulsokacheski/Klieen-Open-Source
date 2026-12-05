import Link from 'next/link'
import Image from 'next/image'
import { CalendarDays, ArrowRight } from 'lucide-react'
import type { LandingBrandDisplay } from '@/lib/landing-logo-display'
import type { ResolvedHeroCtaButton } from '@/lib/landing-hero-ctas'
import { LandingLogoImage } from './LandingLogo'

interface Props {
  businessName: string
  tagline: string
  brandDisplay: LandingBrandDisplay
  bannerUrl: string | null
  hero: {
    kicker: string | null
    tagline: string | null
    scroll_label: string | null
  }
  ctaButtons: ResolvedHeroCtaButton[]
}

export function LandingHero({
  businessName,
  tagline,
  brandDisplay,
  bannerUrl,
  hero,
  ctaButtons,
}: Props) {
  const kicker = hero.kicker?.trim() ?? ''
  const heroTagline = hero.tagline?.trim() || tagline
  const scrollLabel = hero.scroll_label?.trim() ?? ''

  return (
    <section className="lp-hero" id="hero">
      {bannerUrl && (
        <div className="absolute inset-0 z-0 opacity-25" aria-hidden="true">
          <Image
            src={bannerUrl}
            alt=""
            fill
            className="object-cover"
            priority
            unoptimized
          />
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(180deg, color-mix(in srgb, var(--lp-primary-dark) 70%, transparent) 0%, color-mix(in srgb, var(--lp-primary-dark) 90%, transparent) 100%)',
            }}
          />
        </div>
      )}

      <div className="lp-container py-24 md:py-32 text-center max-w-3xl mx-auto">
        {brandDisplay.mode === 'logo' && brandDisplay.url ? (
          <div className="flex justify-center mb-8">
            <LandingLogoImage
              src={brandDisplay.url}
              alt={businessName}
              layout={brandDisplay.layout}
              variant="hero"
            />
          </div>
        ) : brandDisplay.mode === 'avatar' && brandDisplay.url ? (
          <div className="flex justify-center mb-8">
            <Image
              src={brandDisplay.url}
              alt={businessName}
              width={96}
              height={96}
              className="rounded-3xl object-cover w-24 h-24 shadow-2xl border border-white/15"
              unoptimized
            />
          </div>
        ) : null}

        {kicker ? (
          <p className="mb-4 text-xs font-bold uppercase tracking-[0.2em] text-white/70 md:text-sm">
            {kicker}
          </p>
        ) : null}

        <h1 className="lp-display text-4xl md:text-6xl font-semibold leading-tight text-white max-w-3xl mx-auto">
          {businessName}
          {heroTagline ? (
            <span className="mt-3 block text-2xl font-normal italic text-white/85 md:text-3xl">
              {heroTagline}
            </span>
          ) : null}
        </h1>

        {ctaButtons.length > 0 ? (
          <div className="mt-10 flex flex-wrap items-center justify-center gap-3">
            {ctaButtons.map((btn) => {
              const isPrimary = btn.variant === 'primary'
              const className = isPrimary ? 'lp-btn lp-btn-primary' : 'lp-btn lp-btn-on-hero'
              const isExternalAnchor = btn.href.startsWith('#')

              if (isExternalAnchor) {
                return (
                  <a key={`${btn.variant}-${btn.href}`} href={btn.href} className={className}>
                    {isPrimary ? (
                      <>
                        <CalendarDays className="w-4 h-4" />
                        {btn.label}
                        <ArrowRight className="w-4 h-4" />
                      </>
                    ) : (
                      btn.label
                    )}
                  </a>
                )
              }

              return (
                <Link key={`${btn.variant}-${btn.href}`} href={btn.href} className={className}>
                  {isPrimary ? (
                    <>
                      <CalendarDays className="w-4 h-4" />
                      {btn.label}
                      <ArrowRight className="w-4 h-4" />
                    </>
                  ) : (
                    btn.label
                  )}
                </Link>
              )
            })}
          </div>
        ) : null}
        {scrollLabel ? (
          <p className="mt-12 text-xs uppercase tracking-widest text-white/50">{scrollLabel}</p>
        ) : null}
      </div>
    </section>
  )
}
