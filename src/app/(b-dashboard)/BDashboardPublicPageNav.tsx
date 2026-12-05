'use client'

import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useMemo, useState } from 'react'
import {
  Calendar,
  CalendarDays,
  ChevronDown,
  FileText,
  Film,
  Images,
  LayoutTemplate,
  Link2,
  ListOrdered,
  Palette,
  Type,
} from 'lucide-react'
import type { PublicPageTemplate } from '@/lib/actions/business'
import { SidebarPlanTierHint } from '@/components/plans/SidebarPlanTierHint'
import {
  LANDING_SECTION_LABELS,
  LANDING_SECTIONS,
  normalizeLandingSection,
  PROFILE_CAMPAIGN_LINK_PATH,
  profileTabHref,
  resolveProfileTab,
  type LandingSection,
  type ProfileTab,
} from './b/dashboard/profile/profileTabUtils'
import { isSidebarCompactForNavigation } from './sidebarInteraction'

const PROFILE_BASE = '/b/dashboard/profile'

function subLinkClass(active: boolean): string {
  return `flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium transition-all min-w-0 ${
    active
      ? 'bg-surface-container-lowest text-primary shadow-ambient'
      : 'text-on-surface-variant hover:bg-surface-container-highest/50 hover:text-primary hover:translate-x-1'
  }`
}

function nestedLinkClass(active: boolean): string {
  return `flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-all min-w-0 ${
    active
      ? 'bg-primary/10 text-primary'
      : 'text-on-surface-variant hover:bg-surface-container-highest/50 hover:text-primary'
  }`
}

const LANDING_ICONS: Record<LandingSection, typeof Palette> = {
  aparencia: Palette,
  textos: Type,
  secoes: ListOrdered,
  galeria: Images,
  videos: Film,
}

interface Props {
  navLinkClass: (active: boolean) => string
  publicPageTemplate: PublicPageTemplate
  /** Plano Pro+ — landing personalizada (template Site). */
  canLandingCustomize?: boolean
  /** Trava global (admin): quando false, oculta a edição da Agenda no menu. */
  simplifiedPublicPageEnabled?: boolean
}

export function BDashboardPublicPageNav({
  navLinkClass,
  publicPageTemplate,
  canLandingCustomize = true,
  simplifiedPublicPageEnabled = true,
}: Props) {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const router = useRouter()

  const activeTab = useMemo(
    () => resolveProfileTab(searchParams.get('tab') ?? undefined),
    [searchParams],
  )
  const activeSection = useMemo(
    () => normalizeLandingSection(searchParams.get('section') ?? undefined),
    [searchParams],
  )

  const onPublicPage =
    pathname === PROFILE_BASE || pathname === PROFILE_CAMPAIGN_LINK_PATH
  const [expanded, setExpanded] = useState(onPublicPage)
  const open = expanded
  const isLanding = publicPageTemplate === 'landing'
  const onCampaignLinkPage = pathname === PROFILE_CAMPAIGN_LINK_PATH

  function handleToggle() {
    const compact = isSidebarCompactForNavigation()
    if (compact) {
      router.push(profileTabHref('geral'))
    } else {
      setExpanded((o) => !o)
    }
  }

  function isTabActive(tab: ProfileTab, section?: LandingSection): boolean {
    if (!onPublicPage) return false
    if (tab === 'site') {
      return activeTab === 'site' && activeSection === section
    }
    return activeTab === tab
  }

  return (
    <>
      <button
        type="button"
        onClick={handleToggle}
        className={`cursor-pointer w-full ${navLinkClass(onPublicPage)}`}
      >
        <CalendarDays className="w-4 h-4 shrink-0" />
        <span className="sidebar-label flex-1 text-left group-data-[compact=true]/sidebar-shell:hidden">
          Página pública
        </span>
        {!canLandingCustomize ? <SidebarPlanTierHint label="Pro" /> : null}
        <ChevronDown
          className={`sidebar-label w-4 h-4 shrink-0 transition-transform duration-200 group-data-[compact=true]/sidebar-shell:hidden ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div className="sidebar-label ml-3 pl-3 border-l border-outline/20 space-y-0.5 group-data-[compact=true]/sidebar-shell:hidden">
          <Link href={profileTabHref('geral')} className={subLinkClass(isTabActive('geral'))}>
            <FileText className="w-4 h-4 shrink-0" />
            <span className="flex flex-col min-w-0">
              <span className="leading-tight truncate">Geral</span>
              <span
                className={`text-[10px] leading-tight font-normal truncate ${
                  isTabActive('geral') ? 'opacity-75' : 'text-outline'
                }`}
              >
                Nome, contato e estilo ativo
              </span>
            </span>
          </Link>

          {!isLanding && simplifiedPublicPageEnabled && (
            <Link href={profileTabHref('agenda')} className={subLinkClass(isTabActive('agenda'))}>
              <Calendar className="w-4 h-4 shrink-0" />
              <span className="flex flex-col min-w-0">
                <span className="leading-tight truncate">Agenda (Simplificado)</span>
                <span
                  className={`text-[10px] leading-tight font-normal truncate ${
                    isTabActive('agenda') ? 'opacity-75' : 'text-outline'
                  }`}
                >
                  Banner, perfil e avaliações
                </span>
              </span>
            </Link>
          )}

          {!isLanding && !canLandingCustomize && (
            <Link href={profileTabHref('geral')} className={subLinkClass(false)}>
              <LayoutTemplate className="w-4 h-4 shrink-0" />
              <span className="flex flex-col min-w-0">
                <span className="flex min-w-0 items-center gap-1.5 leading-tight">
                  <span className="min-w-0 truncate">Site (Landing Page)</span>
                  <SidebarPlanTierHint label="Pro" inline />
                </span>
                <span className="text-[10px] leading-tight font-normal truncate text-outline">
                  Layout institucional completo
                </span>
              </span>
            </Link>
          )}

          {isLanding && (
            <div className="pt-0.5">
              <p className="flex min-w-0 items-center gap-1.5 px-3 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-on-surface-variant/55 select-none">
                <span className="min-w-0 truncate">Site (Landing Page)</span>
                {!canLandingCustomize ? <SidebarPlanTierHint label="Pro" inline /> : null}
              </p>
              <div className="ml-2 space-y-0.5 border-l border-outline-variant/30 pl-2 pb-1">
                {LANDING_SECTIONS.map((section) => {
                  const Icon = LANDING_ICONS[section]
                  const active = isTabActive('site', section)
                  return (
                    <Link
                      key={section}
                      href={profileTabHref('site', section)}
                      className={nestedLinkClass(active)}
                    >
                      <Icon className="w-3.5 h-3.5 shrink-0 opacity-80" aria-hidden />
                      <span className="truncate">{LANDING_SECTION_LABELS[section]}</span>
                    </Link>
                  )
                })}
              </div>
            </div>
          )}

          <Link
            href={PROFILE_CAMPAIGN_LINK_PATH}
            className={subLinkClass(onCampaignLinkPage)}
          >
            <Link2 className="w-4 h-4 shrink-0" />
            <span className="flex flex-col min-w-0">
              <span className="leading-tight truncate">Link de campanha</span>
              <span
                className={`text-[10px] leading-tight font-normal truncate ${
                  onCampaignLinkPage ? 'opacity-75' : 'text-outline'
                }`}
              >
                Links promocionais de agendamento
              </span>
            </span>
          </Link>
        </div>
      )}
    </>
  )
}
