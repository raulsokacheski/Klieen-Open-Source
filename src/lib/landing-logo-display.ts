import type { LandingLogoLayout } from '@/lib/landing-types'

export type LandingBrandDisplayMode = 'logo' | 'avatar' | 'initials' | 'none'

export interface LandingBrandDisplay {
  mode: LandingBrandDisplayMode
  url: string | null
  layout: LandingLogoLayout
}

function slotHasLogo(enabled: boolean, url: string | null | undefined): boolean {
  return enabled && typeof url === 'string' && url.trim() !== ''
}

export function landingHasAnyActiveLogo(input: {
  headerEnabled: boolean
  headerLogoUrl: string | null | undefined
  heroEnabled: boolean
  heroLogoUrl: string | null | undefined
}): boolean {
  return (
    slotHasLogo(input.headerEnabled, input.headerLogoUrl) ||
    slotHasLogo(input.heroEnabled, input.heroLogoUrl)
  )
}

export function resolveLandingHeaderBrandDisplay(input: {
  headerEnabled: boolean
  headerLogoUrl: string | null | undefined
  headerLogoLayout: LandingLogoLayout
  heroEnabled: boolean
  heroLogoUrl: string | null | undefined
  avatarUrl: string | null | undefined
}): LandingBrandDisplay {
  const layout = input.headerLogoLayout
  if (slotHasLogo(input.headerEnabled, input.headerLogoUrl)) {
    return { mode: 'logo', url: input.headerLogoUrl!.trim(), layout }
  }

  const hasAnyLogo = landingHasAnyActiveLogo(input)
  if (!hasAnyLogo && input.avatarUrl?.trim()) {
    return { mode: 'avatar', url: input.avatarUrl.trim(), layout: 'square' }
  }

  if (input.headerEnabled) {
    return { mode: 'initials', url: null, layout }
  }

  return { mode: 'none', url: null, layout }
}

export function resolveLandingHeroBrandDisplay(input: {
  heroEnabled: boolean
  heroLogoUrl: string | null | undefined
  heroLogoLayout: LandingLogoLayout
  headerEnabled: boolean
  headerLogoUrl: string | null | undefined
  avatarUrl: string | null | undefined
}): LandingBrandDisplay {
  const layout = input.heroLogoLayout
  if (slotHasLogo(input.heroEnabled, input.heroLogoUrl)) {
    return { mode: 'logo', url: input.heroLogoUrl!.trim(), layout }
  }

  const hasAnyLogo = landingHasAnyActiveLogo({
    headerEnabled: input.headerEnabled,
    headerLogoUrl: input.headerLogoUrl,
    heroEnabled: input.heroEnabled,
    heroLogoUrl: input.heroLogoUrl,
  })
  if (!hasAnyLogo && input.avatarUrl?.trim()) {
    return { mode: 'avatar', url: input.avatarUrl.trim(), layout: 'square' }
  }

  return { mode: 'none', url: null, layout }
}
