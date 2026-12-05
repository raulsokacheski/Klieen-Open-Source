'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { Suspense, useState } from 'react'
import type { LocationNavSummary } from '@/lib/actions/locations'
import type { ProfessionalNavSummary } from '@/lib/actions/professionals'
import { BDashboardLocationsNav } from './BDashboardLocationsNav'
import { BDashboardProfessionalsNav, GESTAO_HREF, isGestaoRoute } from './BDashboardProfessionalsNav'
import { BDashboardRecordsNav } from './BDashboardRecordsNav'
import { BDashboardPublicPageNav } from './BDashboardPublicPageNav'
import type { ProntuarioSchemaNavSummary } from '@/lib/actions/prontuario'
import type { PublicPageTemplate } from '@/lib/actions/business'
import { isSidebarCompactForNavigation } from './sidebarInteraction'
import {
  Home,
  BarChart2,
  Wallet,
  Settings,
  BriefcaseBusiness,
  Plug2,
  MessageCircle,
  ShieldAlert,
  FileText,
  ClipboardList,
  BellRing,
  ChevronDown,
  ListChecks,
  CalendarClock,
} from 'lucide-react'
import type { PlanFeatures } from '@/lib/plans/types'
import { hasAnyWhatsAppNotificationFeature } from '@/lib/plans/dashboard-plan-utils'
import { SidebarPlanTierHint } from '@/components/plans/SidebarPlanTierHint'
import type {
  SecretariadoIntegrationModuleKey,
  SecretariadoModuleKey,
  SecretariadoPermissions,
} from '@/lib/secretariado/permissions'
import { hasSecretariadoModule } from '@/lib/secretariado/permissions'

type NavItem = {
  href: string
  label: string
  icon: typeof Home
  preview: boolean
  moduleKey: SecretariadoModuleKey
  /** Quando definido, substitui `isActive(pathname, href)` para destacar o item. */
  matchActive?: (pathname: string) => boolean
}

function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(href + '/')
}

/** Visão geral do painel */
const overviewNavItems: NavItem[] = [
  { href: '/b/dashboard/home', label: 'Início', icon: Home, preview: false, moduleKey: 'b_home' },
  { href: '/b/dashboard/reports', label: 'Relatórios', icon: BarChart2, preview: false, moduleKey: 'b_reports' },
  { href: '/b/dashboard/financeiro', label: 'Financeiro', icon: Wallet, preview: false, moduleKey: 'b_financeiro' },
]

const initialSetupNavItem: NavItem = {
  href: '/b/dashboard/configuracao-inicial',
  label: 'Configuração inicial',
  icon: ListChecks,
  preview: false,
  moduleKey: 'b_setup_wizard',
}

/** Serviços (Unidades = accordion com atalhos no componente dedicado) */
const businessSetupCoreNavItems: NavItem[] = [
  { href: '/b/dashboard/services', label: 'Serviços', icon: BriefcaseBusiness, preview: false, moduleKey: 'b_services' },
]

const navSectionLabelClass =
  'sidebar-label mt-3 px-4 pt-3 pb-1 text-[10px] font-medium uppercase tracking-[0.12em] text-on-surface-variant/50 border-t border-outline-variant/25 group-data-[compact=true]/sidebar-shell:hidden select-none pointer-events-none'

const integrationsSubItems: {
  href: string
  label: string
  desc: string
  icon: typeof MessageCircle
  moduleKey: SecretariadoIntegrationModuleKey
}[] = [
  {
    href: '/b/dashboard/integration',
    label: 'WhatsApp',
    desc: 'Conexão e mensagens',
    icon: MessageCircle,
    moduleKey: 'b_integration_whatsapp',
  },
  {
    href: '/b/dashboard/integration/whatsapp/notificacoes',
    label: 'Notificações WhatsApp',
    desc: 'Lembretes e aviso da agenda',
    icon: BellRing,
    moduleKey: 'b_integration_notifications',
  },
  {
    href: '/b/dashboard/integration/whatsapp/textos',
    label: 'Textos WhatsApp',
    desc: 'Templates e overrides',
    icon: FileText,
    moduleKey: 'b_integration_textos',
  },
]

function isIntegrationsSection(pathname: string): boolean {
  return pathname === '/b/dashboard/integration' || pathname.startsWith('/b/dashboard/integration/')
}

const configItems = [
  { href: '/b/dashboard/config/geral',       label: 'Geral',          icon: Settings,    desc: 'Configurações gerais',   danger: false },
  { href: '/b/dashboard/config/cadastro',    label: 'Cadastro',       icon: FileText,    desc: 'CNPJ e endereço fiscal', danger: false },
  { href: '/b/dashboard/config/documentos-clinicos', label: 'Documentos clínicos', icon: ClipboardList, desc: 'Recibo, declaração e ficha', danger: false },
  { href: '/b/dashboard/config/zona-perigo', label: 'Zona de Perigo', icon: ShieldAlert, desc: 'Configurações críticas', danger: true  },
]


function navLinkClass(active: boolean): string {
  return `sidebar-nav-item flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all ${
    active
      ? 'bg-surface-container-lowest text-primary shadow-ambient'
      : 'text-on-surface-variant hover:bg-surface-container-highest/50 hover:text-primary hover:translate-x-1'
  } group-data-[compact=true]/sidebar-shell:justify-center group-data-[compact=true]/sidebar-shell:px-3`
}

interface BDashboardSidebarNavProps {
  publicPageTemplate: PublicPageTemplate
  /** Trava global (admin): quando false, oculta a edição da Agenda no menu. */
  simplifiedPublicPageEnabled?: boolean
  locationsNav?: LocationNavSummary[]
  professionalsNav?: ProfessionalNavSummary[]
  recordsNav?: ProntuarioSchemaNavSummary[]
  setupPendingCount?: number
  planFeatures?: PlanFeatures
  secretariadoPermissions?: SecretariadoPermissions | null
  isSecretariadoMode?: boolean
}

function moduleAllowed(
  key: SecretariadoModuleKey,
  isSecretariadoMode: boolean,
  permissions: SecretariadoPermissions | null | undefined,
): boolean {
  if (!isSecretariadoMode) return true
  if (!permissions) return false
  return hasSecretariadoModule(key, permissions)
}

export function BDashboardSidebarNav({
  publicPageTemplate,
  simplifiedPublicPageEnabled = true,
  locationsNav = [],
  professionalsNav = [],
  recordsNav = [],
  setupPendingCount = 0,
  planFeatures,
  secretariadoPermissions = null,
  isSecretariadoMode = false,
}: BDashboardSidebarNavProps) {
  const canShow = (key: SecretariadoModuleKey) =>
    moduleAllowed(key, isSecretariadoMode, secretariadoPermissions)
  const pathname = usePathname()
  const router = useRouter()
  const isOnConfig = pathname.startsWith('/b/dashboard/config')
  const isOnIntegrations = isIntegrationsSection(pathname)
  const [settingsExpanded, setSettingsExpanded] = useState(isOnConfig)
  const [integrationsExpanded, setIntegrationsExpanded] = useState(isOnIntegrations)
  const settingsOpen = settingsExpanded
  const integrationsOpen = integrationsExpanded

  const showFinanceiroTier = planFeatures && !planFeatures.financeiro_basico
  const showRelatoriosTier = planFeatures && !planFeatures.relatorios
  const showTextosProTier = planFeatures && !planFeatures.whatsapp_templates_edit
  const canWriteProntuario = planFeatures?.prontuario ?? true
  const canInviteProfessionals = planFeatures?.professional_invite ?? true
  const canLandingCustomize = planFeatures?.landing_customization ?? true
  const showIntegrationsBasicoTier = planFeatures && !hasAnyWhatsAppNotificationFeature(planFeatures)

  function handleSettingsClick() {
    const compact = isSidebarCompactForNavigation()
    if (compact) {
      router.push(configItems[0].href)
    } else {
      setSettingsExpanded(o => !o)
    }
  }

  const visibleIntegrationItems = integrationsSubItems.filter((item) => canShow(item.moduleKey))
  const showIntegrationsNav = visibleIntegrationItems.length > 0

  function handleIntegrationsClick() {
    const compact = isSidebarCompactForNavigation()
    if (compact) {
      router.push(visibleIntegrationItems[0]?.href ?? integrationsSubItems[0].href)
    } else {
      setIntegrationsExpanded((o) => !o)
    }
  }

  return (
    <div className="flex-1 min-h-0 overflow-y-auto flex flex-col">
      <nav className="p-3 space-y-1">
        {canShow(initialSetupNavItem.moduleKey) && (() => {
          const active = isActive(pathname, initialSetupNavItem.href)
          return (
            <Link key={initialSetupNavItem.href} href={initialSetupNavItem.href} className={navLinkClass(active)}>
              <initialSetupNavItem.icon className="w-4 h-4 shrink-0" />
              <span className="sidebar-label flex-1 group-data-[compact=true]/sidebar-shell:hidden">
                {initialSetupNavItem.label}
              </span>
              {setupPendingCount > 0 && (
                <span
                  className={`sidebar-label ml-auto min-w-[1.25rem] rounded-full px-1.5 py-0.5 text-center text-[10px] font-bold leading-none group-data-[compact=true]/sidebar-shell:hidden ${
                    active
                      ? 'bg-primary text-on-primary'
                      : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                  }`}
                >
                  {setupPendingCount}
                </span>
              )}
            </Link>
          )
        })()}

        {overviewNavItems.filter((item) => canShow(item.moduleKey)).map((item) => {
          const active = isActive(pathname, item.href)
          const tierHint =
            item.href.includes('/financeiro') && showFinanceiroTier
              ? 'Pro'
              : item.href.includes('/reports') && showRelatoriosTier
                ? 'Pro'
                : null
          return (
            <Link key={item.href} href={item.href} className={navLinkClass(active)}>
              <item.icon className="w-4 h-4 shrink-0" />
              <span className="sidebar-label flex-1 group-data-[compact=true]/sidebar-shell:hidden">{item.label}</span>
              {tierHint ? <SidebarPlanTierHint label={tierHint} /> : null}
              {item.preview && (
                <span
                  className={`sidebar-label ml-auto text-[10px] font-bold uppercase tracking-wide rounded-full px-1.5 py-0.5 leading-none group-data-[compact=true]/sidebar-shell:hidden ${
                    active
                      ? 'bg-primary-fixed/30 text-primary'
                      : 'bg-secondary-container text-on-secondary-container'
                  }`}
                >
                  Preview
                </span>
              )}
            </Link>
          )
        })}

        {(canShow('b_locations') || canShow('b_services') || canShow('b_professionals') || canShow('b_records') || canShow('b_gestao') || canShow('b_profile')) && (
        <p role="presentation" className={navSectionLabelClass}>
          Configuração do negócio
        </p>
        )}

        {canShow('b_locations') && (
        <Suspense fallback={null}>
          <BDashboardLocationsNav locations={locationsNav} navLinkClass={navLinkClass} />
        </Suspense>
        )}

        {businessSetupCoreNavItems.filter((item) => canShow(item.moduleKey)).map((item) => {
          const active = isActive(pathname, item.href)
          return (
            <Link key={item.href} href={item.href} className={navLinkClass(active)}>
              <item.icon className="w-4 h-4 shrink-0" />
              <span className="sidebar-label flex-1 group-data-[compact=true]/sidebar-shell:hidden">{item.label}</span>
            </Link>
          )
        })}

        {canShow('b_professionals') && (
        <Suspense fallback={null}>
          <BDashboardProfessionalsNav
            professionals={professionalsNav}
            navLinkClass={navLinkClass}
            canInviteProfessionals={canInviteProfessionals && !isSecretariadoMode}
          />
        </Suspense>
        )}

        {canShow('b_records') && (
        <Suspense fallback={null}>
          <BDashboardRecordsNav
            schemas={recordsNav}
            navLinkClass={navLinkClass}
            canWriteProntuario={canWriteProntuario}
          />
        </Suspense>
        )}

        {canShow('b_gestao') && (
        <Link href={GESTAO_HREF} className={navLinkClass(isGestaoRoute(pathname))}>
          <CalendarClock className="w-4 h-4 shrink-0" />
          <span className="sidebar-label flex-1 group-data-[compact=true]/sidebar-shell:hidden">Gestão</span>
        </Link>
        )}

        {canShow('b_profile') && (
        <Suspense fallback={null}>
          <BDashboardPublicPageNav
            navLinkClass={navLinkClass}
            publicPageTemplate={publicPageTemplate}
            canLandingCustomize={canLandingCustomize}
            simplifiedPublicPageEnabled={simplifiedPublicPageEnabled}
          />
        </Suspense>
        )}

        {showIntegrationsNav && (
        <>
        <p role="presentation" className={navSectionLabelClass}>
          Operação
        </p>

        <button
          type="button"
          onClick={handleIntegrationsClick}
          className={`cursor-pointer w-full ${navLinkClass(isOnIntegrations)}`}
        >
          <Plug2 className="w-4 h-4 shrink-0" />
          <span className="sidebar-label flex-1 text-left group-data-[compact=true]/sidebar-shell:hidden">
            Integrações
          </span>
          {showIntegrationsBasicoTier ? <SidebarPlanTierHint label="Pro" /> : null}
          <ChevronDown
            className={`sidebar-label w-4 h-4 shrink-0 transition-transform duration-200 group-data-[compact=true]/sidebar-shell:hidden ${
              integrationsOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {integrationsOpen && (
          <div className="sidebar-label ml-3 pl-3 border-l border-outline/20 space-y-0.5 group-data-[compact=true]/sidebar-shell:hidden">
            {visibleIntegrationItems.map(({ href, label, desc, icon: Icon }) => {
              const active = isActive(pathname, href)
              const tierHint =
                href.includes('/whatsapp/textos') && showTextosProTier ? 'Pro' : null
              return (
                <Link
                  key={href}
                  href={href}
                  className={`flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium transition-all ${
                    active
                      ? 'bg-surface-container-lowest text-primary shadow-ambient'
                      : 'text-on-surface-variant hover:bg-surface-container-highest/50 hover:text-primary hover:translate-x-1'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0 text-[#25D366]" />
                  <span className="flex flex-col min-w-0 flex-1">
                    <span className="flex min-w-0 items-center gap-1.5 leading-tight">
                      <span className="min-w-0 truncate">{label}</span>
                      {tierHint ? <SidebarPlanTierHint label={tierHint} inline /> : null}
                    </span>
                    <span
                      className={`text-[10px] leading-tight font-normal truncate ${
                        active ? 'opacity-75' : 'text-outline'
                      }`}
                    >
                      {desc}
                    </span>
                  </span>
                </Link>
              )
            })}
          </div>
        )}
        </>
        )}

        {canShow('b_config') && (
        <>
        {/* Settings accordion trigger */}
        <button
          type="button"
          onClick={handleSettingsClick}
          className={`sidebar-nav-item cursor-pointer w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all ${
            isOnConfig
              ? 'bg-surface-container-lowest text-primary shadow-ambient'
              : 'text-on-surface-variant hover:bg-surface-container-highest/50 hover:text-primary hover:translate-x-1'
          } group-data-[compact=true]/sidebar-shell:justify-center group-data-[compact=true]/sidebar-shell:px-3`}
        >
          <Settings className="w-4 h-4 shrink-0" />
          <span className="sidebar-label flex-1 text-left group-data-[compact=true]/sidebar-shell:hidden">Configurações</span>
          <ChevronDown
            className={`sidebar-label w-4 h-4 shrink-0 transition-transform duration-200 group-data-[compact=true]/sidebar-shell:hidden ${
              settingsOpen ? 'rotate-180' : ''
            }`}
          />
        </button>

        {/* Settings accordion sub-items */}
        {settingsOpen && (
          <div className="sidebar-label ml-3 pl-3 border-l border-outline/20 space-y-0.5 group-data-[compact=true]/sidebar-shell:hidden">
            {configItems.filter((item) => !item.danger).map(({ href, label, icon: Icon, desc, danger }) => {
              const active = isActive(pathname, href)
              return (
                <Link
                  key={href}
                  href={href}
                  className={`flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium transition-all ${
                    active
                      ? danger
                        ? 'bg-error-container/30 text-error'
                        : 'bg-surface-container-lowest text-primary shadow-ambient'
                      : danger
                        ? 'text-error hover:bg-error-container/20'
                        : 'text-on-surface-variant hover:bg-surface-container-highest/50 hover:text-primary hover:translate-x-1'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="flex flex-col min-w-0">
                    <span className="leading-tight truncate">{label}</span>
                    <span className={`text-[10px] leading-tight font-normal truncate ${
                      active ? 'opacity-75' : 'text-outline'
                    }`}>
                      {desc}
                    </span>
                  </span>
                </Link>
              )
            })}
          </div>
        )}
        </>
        )}
      </nav>
    </div>
  )
}
