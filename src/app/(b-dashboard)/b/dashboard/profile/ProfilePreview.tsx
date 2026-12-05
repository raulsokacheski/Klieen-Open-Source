import Image from 'next/image'
import { Building2, Camera } from 'lucide-react'
import type { PublicPageTemplate } from '@/lib/actions/business'
import { normalizePracticeAreas, professionalOneLineLabel } from '@/lib/professional-display'

interface BusinessPreview {
  name: string
  description: string | null
  profession?: string | null
  practice_areas?: unknown
  specialty?: string | null
  banner_url: string | null
  avatar_url: string | null
  avatar_layout?: 'square' | 'horizontal' | null
}

import { landingHasAnyActiveLogo } from '@/lib/landing-logo-display'

interface LandingPreview {
  landing_header_logo_url?: string | null
  landing_header_logo_enabled?: boolean
  landing_hero_logo_url?: string | null
  landing_hero_logo_enabled?: boolean
  hero_kicker?: string | null
  hero_tagline?: string | null
}

interface Props {
  template: PublicPageTemplate
  business: BusinessPreview
  landing?: LandingPreview | null
  variant?: 'default' | 'page-top' | 'embedded'
  className?: string
}

export function ProfilePreview({ template, business, landing, variant = 'default', className = '' }: Props) {
  const isPageTop = variant === 'page-top'
  const isEmbedded = variant === 'embedded'
  const previewCredentials = professionalOneLineLabel(
    business.profession,
    normalizePracticeAreas(business.practice_areas),
    business.specialty,
  )

  if (isPageTop || isEmbedded) {
    const hasAnyLogo = landingHasAnyActiveLogo({
      headerEnabled: landing?.landing_header_logo_enabled !== false,
      headerLogoUrl: landing?.landing_header_logo_url,
      heroEnabled: landing?.landing_hero_logo_enabled !== false,
      heroLogoUrl: landing?.landing_hero_logo_url,
    })
    const logoUrl =
      template === 'landing' &&
      landing?.landing_header_logo_enabled !== false &&
      landing?.landing_header_logo_url?.trim()
        ? landing.landing_header_logo_url.trim()
        : template === 'landing' && !hasAnyLogo
          ? business.avatar_url
          : template === 'landing'
            ? null
            : business.avatar_url

    const subtitle =
      template === 'landing'
        ? landing?.hero_tagline?.trim() ||
          landing?.hero_kicker?.trim() ||
          business.description?.trim() ||
          null
        : previewCredentials || business.description?.trim() || null

    return (
      <div
        className={[
          isEmbedded
            ? 'flex min-w-0 items-center gap-3 px-4 py-3.5 sm:px-5 sm:py-4'
            : 'flex min-w-0 items-center gap-2.5 rounded-xl border border-outline-variant/40 bg-surface-container-lowest px-3 py-2 shadow-sm',
          className,
        ].join(' ')}
      >
        <div className={`relative shrink-0 overflow-hidden rounded-xl border border-outline-variant/30 bg-white ${
          business.avatar_layout === 'horizontal' && template !== 'landing'
            ? isEmbedded
              ? 'h-11 w-[4.75rem]'
              : 'h-9 w-16'
            : isEmbedded
              ? 'h-11 w-11'
              : 'h-9 w-9'
        }`}>
          {logoUrl ? (
            <Image
              src={logoUrl}
              alt=""
              fill
              className="object-contain p-0.5"
              unoptimized
            />
          ) : (
            <div className="absolute inset-0 flex items-center justify-center">
              <Building2 className="h-4 w-4 text-outline" aria-hidden />
            </div>
          )}
        </div>
        <div className="min-w-0 flex-1">
          {isEmbedded ? (
            <p className="text-[10px] font-bold uppercase tracking-wider text-outline">Identidade</p>
          ) : null}
          <p className="truncate text-sm font-bold leading-tight text-on-surface">{business.name}</p>
          {subtitle ? (
            <p className={`truncate leading-tight text-on-surface-variant ${isEmbedded ? 'text-xs' : 'text-[11px]'}`}>
              {subtitle}
            </p>
          ) : null}
        </div>
      </div>
    )
  }

  if (template === 'landing') {
    const hasAnyLogo = landingHasAnyActiveLogo({
      headerEnabled: landing?.landing_header_logo_enabled !== false,
      headerLogoUrl: landing?.landing_header_logo_url,
      heroEnabled: landing?.landing_hero_logo_enabled !== false,
      heroLogoUrl: landing?.landing_hero_logo_url,
    })
    const logoUrl =
      landing?.landing_header_logo_enabled !== false && landing?.landing_header_logo_url?.trim()
        ? landing.landing_header_logo_url.trim()
        : !hasAnyLogo
          ? business.avatar_url
          : null
    const tagline =
      landing?.hero_tagline?.trim() ||
      landing?.hero_kicker?.trim() ||
      business.description?.trim() ||
      null

    return (
      <div className={`rounded-3xl border border-outline-variant/50 bg-surface-container-lowest overflow-hidden shadow-[0_8px_20px_rgba(0,80,97,0.07)] ${className}`.trim()}>
        <div className="flex flex-col items-center gap-3 px-4 py-6 text-center">
          <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-2xl border border-outline-variant/30 bg-surface-container-high">
            {logoUrl ? (
              <Image src={logoUrl} alt="Logo" fill className="object-contain p-1" unoptimized />
            ) : (
              <div className="absolute inset-0 flex items-center justify-center">
                <Building2 className="w-6 h-6 text-outline" />
              </div>
            )}
          </div>
          <div>
            <p className="text-sm font-extrabold text-on-surface">{business.name}</p>
            {tagline && (
              <p className="mt-1 line-clamp-3 text-xs leading-relaxed text-on-surface-variant">{tagline}</p>
            )}
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className={`rounded-3xl border border-outline-variant/50 bg-surface-container-lowest overflow-hidden shadow-[0_8px_20px_rgba(0,80,97,0.07)] ${className}`.trim()}>
      <div className="relative h-24 bg-surface-container-high">
        {business.banner_url ? (
          <Image src={business.banner_url} alt="Banner" fill className="object-cover" unoptimized />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center">
            <Camera className="w-5 h-5 text-outline" />
          </div>
        )}
        <div className="absolute -bottom-5 left-4">
          <div
            className={[
              'relative overflow-hidden rounded-xl border-2 border-surface-container-lowest bg-white',
              business.avatar_layout === 'horizontal' ? 'h-12 w-28' : 'h-12 w-12',
            ].join(' ')}
          >
            {business.avatar_url ? (
              <Image
                src={business.avatar_url}
                alt="Logotipo"
                fill
                className="object-contain p-1"
                unoptimized
              />
            ) : (
              <div className="absolute inset-0 flex items-center justify-center bg-surface-container-high">
                <Building2 className="w-5 h-5 text-outline" />
              </div>
            )}
          </div>
        </div>
      </div>
      <div className="px-4 pb-5 pt-8">
        <p className="text-sm font-extrabold leading-tight text-on-surface">{business.name}</p>
        {previewCredentials && (
          <p className="mt-0.5 text-xs text-on-surface-variant">{previewCredentials}</p>
        )}
        {business.description && (
          <p className="mt-2 line-clamp-3 text-xs leading-relaxed text-on-surface-variant/70">
            {business.description}
          </p>
        )}
      </div>
    </div>
  )
}
