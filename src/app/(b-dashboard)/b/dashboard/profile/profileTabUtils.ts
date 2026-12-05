export type ProfileTab = 'geral' | 'agenda' | 'site'

export const PROFILE_CAMPAIGN_LINK_PATH = '/b/dashboard/profile/campaign-link'

export type LandingSection = 'aparencia' | 'textos' | 'secoes' | 'galeria' | 'videos'

export const LANDING_SECTIONS: LandingSection[] = [
  'aparencia',
  'textos',
  'secoes',
  'galeria',
  'videos',
]

export const LANDING_SECTION_LABELS: Record<LandingSection, string> = {
  aparencia: 'Aparência',
  textos: 'Textos',
  secoes: 'Seções',
  galeria: 'Galeria',
  videos: 'Vídeos',
}

export function normalizeLandingSection(value: string | undefined): LandingSection {
  if (value && LANDING_SECTIONS.includes(value as LandingSection)) {
    return value as LandingSection
  }
  return 'aparencia'
}

export function resolveProfileTab(rawTab: string | undefined): ProfileTab {
  if (rawTab === 'conteudo' || rawTab === 'estilo') return 'geral'
  if (rawTab === 'agenda') return 'agenda'
  if (rawTab === 'site') return 'site'
  if (rawTab === 'geral') return 'geral'
  return 'geral'
}

export function profileTabHref(tab: ProfileTab, section?: LandingSection): string {
  const base = '/b/dashboard/profile'
  if (tab === 'geral') return base
  if (tab === 'agenda') return `${base}?tab=agenda`
  return `${base}?tab=site&section=${section ?? 'aparencia'}`
}
