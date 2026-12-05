'use client'

import { useMemo } from 'react'
import { usePathname } from 'next/navigation'
import type { PublicPageTemplate } from '@/lib/actions/business'
import {
  LANDING_SECTION_LABELS,
  LANDING_SECTIONS,
  PROFILE_CAMPAIGN_LINK_PATH,
  profileTabHref,
  type LandingSection,
  type ProfileTab,
} from './profileTabUtils'
import { ProfileSectionSelect } from './ProfileSectionSelect'

interface Props {
  activeTab: ProfileTab
  activeSection: LandingSection
  template: PublicPageTemplate
  canLandingCustomize?: boolean
  /** Trava global: quando false, a edição da Agenda some do seletor. */
  simplifiedEnabled?: boolean
}

function buildMobileOptions(
  template: PublicPageTemplate,
  canLandingCustomize: boolean,
  simplifiedEnabled: boolean,
) {
  const options: { value: string; label: string; tab: ProfileTab; section?: LandingSection; href?: string }[] = [
    { value: 'geral', label: 'Geral', tab: 'geral' },
  ]

  if (template === 'agenda') {
    if (simplifiedEnabled) {
      options.push({ value: 'agenda', label: 'Agenda (Simplificado)', tab: 'agenda' })
    }
    if (!canLandingCustomize) {
      options.push({
        value: 'landing-pro',
        label: 'Site (Landing Page) · Pro',
        tab: 'geral',
      })
    }
  } else {
    const proSuffix = canLandingCustomize ? '' : ' · Pro'
    options.push(
      ...LANDING_SECTIONS.map((section) => ({
        value: `site-${section}`,
        label: `Site — ${LANDING_SECTION_LABELS[section]}${proSuffix}`,
        tab: 'site' as const,
        section,
      })),
    )
  }

  options.push({
    value: 'campaign-link',
    label: 'Link de campanha',
    tab: 'geral',
    href: PROFILE_CAMPAIGN_LINK_PATH,
  })

  return options
}

function mobileValue(tab: ProfileTab, section: LandingSection): string {
  if (tab === 'geral') return 'geral'
  if (tab === 'agenda') return 'agenda'
  return `site-${section}`
}

export function ProfileMobileNav({
  activeTab,
  activeSection,
  template,
  canLandingCustomize = true,
  simplifiedEnabled = true,
}: Props) {
  const pathname = usePathname()
  const options = useMemo(
    () => buildMobileOptions(template, canLandingCustomize, simplifiedEnabled),
    [template, canLandingCustomize, simplifiedEnabled],
  )
  const value =
    pathname === PROFILE_CAMPAIGN_LINK_PATH
      ? 'campaign-link'
      : mobileValue(activeTab, activeSection)

  return (
    <div className="lg:hidden">
      <ProfileSectionSelect
        label="Seção da página pública"
        options={options.map((o) => ({ value: o.value, label: o.label }))}
        value={value}
        buildHref={(v) => {
          const opt = options.find((o) => o.value === v)
          if (!opt) return profileTabHref('geral')
          if (opt.href) return opt.href
          return profileTabHref(opt.tab, opt.section)
        }}
      />
    </div>
  )
}
