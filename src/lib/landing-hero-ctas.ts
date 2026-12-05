import type { LandingSectionEnabled, LandingUiTexts } from '@/lib/landing-types'

export const HERO_CTA_TARGETS = ['unidades', 'agendar', 'colecoes'] as const
export type HeroCtaTarget = (typeof HERO_CTA_TARGETS)[number]

export const HERO_CTA_TARGET_LABELS: Record<HeroCtaTarget, string> = {
  unidades: 'Unidades na página',
  agendar: 'Agendar online',
  colecoes: 'Serviços na página',
}

export const HERO_CTA_UI_KEYS = [
  'hero_primary_enabled',
  'hero_secondary_enabled',
  'hero_primary_target',
  'hero_secondary_target',
] as const

export type HeroCtaUiKey = (typeof HERO_CTA_UI_KEYS)[number]

export const HERO_CTA_UI_DEFAULTS: Record<HeroCtaUiKey, string> = {
  hero_primary_enabled: '1',
  hero_secondary_enabled: '1',
  hero_primary_target: 'agendar',
  hero_secondary_target: 'colecoes',
}

export type LandingHeroCtaUiConfig = {
  primaryEnabled: boolean
  secondaryEnabled: boolean
  primaryTarget: HeroCtaTarget
  secondaryTarget: HeroCtaTarget
}

export type LandingHeroCtaContext = {
  slug: string
  sectionEnabled: LandingSectionEnabled
  hasUnits: boolean
  hasServices: boolean
}

export type ResolvedHeroCtaButton = {
  label: string
  href: string
  variant: 'primary' | 'secondary'
}

function parseBool(raw: string | undefined): boolean {
  return raw === '1'
}

function parseTarget(raw: string | undefined, fallback: HeroCtaTarget): HeroCtaTarget {
  const v = raw?.trim().toLowerCase()
  if (v === 'unidades' || v === 'agendar' || v === 'colecoes') return v
  return fallback
}

export function parseHeroCtaUiConfig(ui: LandingUiTexts): LandingHeroCtaUiConfig {
  return {
    primaryEnabled: parseBool(ui.hero_primary_enabled ?? HERO_CTA_UI_DEFAULTS.hero_primary_enabled),
    secondaryEnabled: parseBool(
      ui.hero_secondary_enabled ?? HERO_CTA_UI_DEFAULTS.hero_secondary_enabled,
    ),
    primaryTarget: parseTarget(
      ui.hero_primary_target,
      HERO_CTA_UI_DEFAULTS.hero_primary_target as HeroCtaTarget,
    ),
    secondaryTarget: parseTarget(
      ui.hero_secondary_target,
      HERO_CTA_UI_DEFAULTS.hero_secondary_target as HeroCtaTarget,
    ),
  }
}

export function isHeroCtaTargetAvailable(
  target: HeroCtaTarget,
  ctx: LandingHeroCtaContext,
): boolean {
  switch (target) {
    case 'unidades':
      return ctx.sectionEnabled.unidades && ctx.hasUnits
    case 'colecoes':
      return ctx.sectionEnabled.colecoes && ctx.hasServices
    case 'agendar':
      return true
    default:
      return false
  }
}

export function getAvailableHeroCtaTargets(ctx: LandingHeroCtaContext): HeroCtaTarget[] {
  return HERO_CTA_TARGETS.filter((t) => isHeroCtaTargetAvailable(t, ctx))
}

export function heroCtaHref(slug: string, target: HeroCtaTarget): string {
  switch (target) {
    case 'unidades':
      return '#unidades'
    case 'colecoes':
      return '#colecoes'
    case 'agendar':
      return `/${slug}/schedule`
    default:
      return `/${slug}/schedule`
  }
}

export function resolveHeroCtaButtons(params: {
  slug: string
  sectionEnabled: LandingSectionEnabled
  hasUnits: boolean
  hasServices: boolean
  ui: LandingUiTexts
  primaryLabel: string | null
  secondaryLabel: string | null
}): ResolvedHeroCtaButton[] {
  const ctx: LandingHeroCtaContext = {
    slug: params.slug,
    sectionEnabled: params.sectionEnabled,
    hasUnits: params.hasUnits,
    hasServices: params.hasServices,
  }
  const config = parseHeroCtaUiConfig(params.ui)
  const out: ResolvedHeroCtaButton[] = []

  if (config.primaryEnabled) {
    const label = params.primaryLabel?.trim() ?? ''
    if (label && isHeroCtaTargetAvailable(config.primaryTarget, ctx)) {
      out.push({
        label,
        href: heroCtaHref(params.slug, config.primaryTarget),
        variant: 'primary',
      })
    }
  }

  if (config.secondaryEnabled && out.length < 2) {
    const label = params.secondaryLabel?.trim() ?? ''
    if (label && isHeroCtaTargetAvailable(config.secondaryTarget, ctx)) {
      out.push({
        label,
        href: heroCtaHref(params.slug, config.secondaryTarget),
        variant: 'secondary',
      })
    }
  }

  return out
}
