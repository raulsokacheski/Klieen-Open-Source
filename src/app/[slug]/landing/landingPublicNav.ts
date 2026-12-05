import type { LandingSectionEnabled } from '@/lib/landing-types'

export type LandingPublicNavItem = { key: string; label: string; href: string }

export function getVisibleLandingPublicNavItems(
  sectionEnabled: LandingSectionEnabled,
  menuTexts: {
    sobre: string
    unidades: string
    galeria: string
    video: string
    colecoes: string
    profissionais: string
  },
  hasGallery: boolean,
  hasVideo: boolean,
  hasProfessionals: boolean,
): LandingPublicNavItem[] {
  type NavItem = { key: string; label: string; href: string; visible: boolean }
  const items: NavItem[] = [
    { key: 'sobre', label: menuTexts.sobre, href: '#sobre', visible: sectionEnabled.sobre },
    {
      key: 'unidades',
      label: menuTexts.unidades,
      href: '#unidades',
      visible: sectionEnabled.unidades,
    },
    {
      key: 'galeria',
      label: menuTexts.galeria,
      href: '#galeria',
      visible: sectionEnabled.galeria && hasGallery,
    },
    { key: 'video', label: menuTexts.video, href: '#video-1', visible: hasVideo },
    {
      key: 'colecoes',
      label: menuTexts.colecoes,
      href: '#colecoes',
      visible: sectionEnabled.colecoes,
    },
    {
      key: 'profissionais',
      label: menuTexts.profissionais,
      href: '#profissionais',
      visible: sectionEnabled.profissionais && hasProfessionals,
    },
  ]

  return items.filter((i) => i.visible).map(({ key, label, href }) => ({ key, label, href }))
}
