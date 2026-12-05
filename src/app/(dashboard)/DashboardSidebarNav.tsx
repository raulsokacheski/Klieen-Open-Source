'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useState, useEffect, useMemo } from 'react'
import { useLinkedDelegationNav } from './LinkedDelegationNavContext'
import { useDashboardPlan } from '@/components/plans/PlanCapabilitiesContext'
import { SidebarPlanTierHint } from '@/components/plans/SidebarPlanTierHint'
import {
  Home, CalendarDays, Inbox,
  Clock, Users, BarChart2, Wallet, Settings,
  BriefcaseBusiness, CalendarRange, ChevronDown, ArrowLeft, UserCheck,
} from 'lucide-react'
import type { SecretariadoModuleKey } from '@/lib/secretariado/permissions'
import { hasSecretariadoModule } from '@/lib/secretariado/permissions'
import { useProfessionalFilter } from './ProfessionalFilterContext'
import { usePDashboardNavCounts } from './PDashboardNavCountsContext'

const navItems = [
  { href: '/p/dashboard/home',        label: 'Início',           icon: Home,              preview: false, moduleKey: 'p_home' as SecretariadoModuleKey, countKey: null as null },
  { href: '/p/dashboard/agenda',      label: 'Agenda',           icon: CalendarDays,      preview: false, moduleKey: 'p_agenda' as SecretariadoModuleKey,  countKey: null },
  { href: '/p/dashboard/check-in',    label: 'Check-in',         icon: UserCheck,         preview: false, moduleKey: 'p_check_in' as SecretariadoModuleKey,  countKey: 'checkIn' as const },
  { href: '/p/dashboard/requests',    label: 'Solicitações',     icon: Inbox,             preview: false, moduleKey: 'p_requests' as SecretariadoModuleKey,  countKey: 'requests' as const },
  { href: '/p/dashboard/consultas',   label: 'Consultas',        icon: CalendarRange,     preview: false, moduleKey: 'p_consultas' as SecretariadoModuleKey, countKey: null },
  { href: '/p/dashboard/patients',    label: 'Meus Pacientes',   icon: Users,             preview: false, moduleKey: 'p_patients' as SecretariadoModuleKey, countKey: null },
  { href: '/p/dashboard/reports',     label: 'Meus Relatórios',  icon: BarChart2,         preview: false, moduleKey: 'p_reports' as SecretariadoModuleKey, countKey: null },
  { href: '/p/dashboard/financeiro/lancamentos', label: 'Financeiro', icon: Wallet, preview: false, moduleKey: 'p_financeiro' as SecretariadoModuleKey, countKey: null },
]

type ConfigNavItem = {
  href: string
  label: string
  desc: string
  danger: boolean
}

const configItems: ConfigNavItem[] = [
  {
    href: '/p/dashboard/config/geral',
    label: 'Geral',
    desc: 'Perfil e preferências',
    danger: false,
  },
  {
    href: '/p/dashboard/config/my-schedule',
    label: 'Meus Horários',
    desc: 'Dias e horários de trabalho',
    danger: false,
  },
  {
    href: '/p/dashboard/config/my-services',
    label: 'Meus Serviços',
    desc: 'Serviços na agenda',
    danger: false,
  },
  {
    href: '/p/dashboard/config/compartilhamento',
    label: 'Compartilhamento',
    desc: 'Links de agendamento',
    danger: false,
  },
]

function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(href + '/')
}

function SidebarNavCountBadge({
  count,
  tone,
  variant,
}: {
  count: number
  tone: 'amber' | 'error'
  variant: 'inline' | 'icon'
}) {
  const label = count > 99 ? '99+' : String(count)
  const toneClass =
    tone === 'amber'
      ? 'bg-amber-500/15 text-amber-800 dark:text-amber-200'
      : 'bg-error/15 text-error'

  if (variant === 'icon') {
    return (
      <span
        className={`absolute -right-1.5 -top-1.5 hidden min-w-[1.125rem] rounded-full px-1 py-0.5 text-center text-[10px] font-bold leading-none tabular-nums group-data-[compact=true]/sidebar-shell:inline-flex group-data-[compact=true]/sidebar-shell:items-center group-data-[compact=true]/sidebar-shell:justify-center ${toneClass}`}
        aria-hidden
      >
        {label}
      </span>
    )
  }

  return (
    <span
      className={`sidebar-label ml-auto shrink-0 rounded-full px-2 py-0.5 text-xs font-bold tabular-nums group-data-[compact=true]/sidebar-shell:hidden ${toneClass}`}
      aria-hidden
    >
      {label}
    </span>
  )
}

export function DashboardSidebarNav() {
  const pathname = usePathname()
  const router = useRouter()
  const delegationNav = useLinkedDelegationNav()
  const plan = useDashboardPlan()
  const { isTempProfessional, secretariadoPermissions } = delegationNav
  const { archiveMode, archivePatientsPath } = useProfessionalFilter()
  const { waitingCheckInCount, pendingRequestsCount } = usePDashboardNavCounts()

  const countForItem = (countKey: 'checkIn' | 'requests' | null): number => {
    if (countKey === 'checkIn') return waitingCheckInCount
    if (countKey === 'requests') return pendingRequestsCount
    return 0
  }

  const showFinanceiroBasico = Boolean(plan && !plan.features.financeiro_basico)
  const showRelatoriosPro = Boolean(plan && !plan.features.relatorios)
  const showCompartilhamentoPro = Boolean(plan && !plan.features.landing_customization)

  const visibleNavItems = useMemo(() => {
    if (archiveMode) {
      const href = archivePatientsPath ?? '/p/dashboard/patients'
      return [{ href, label: 'Pacientes (arquivo)', icon: Users, preview: false, moduleKey: 'p_patients' as SecretariadoModuleKey, countKey: null as null }]
    }
    if (!isTempProfessional || !secretariadoPermissions) {
      return navItems
    }
    return navItems.filter((item) => hasSecretariadoModule(item.moduleKey, secretariadoPermissions))
  }, [archiveMode, archivePatientsPath, isTempProfessional, secretariadoPermissions])
  const visibleConfigItems = useMemo(
    () => (isTempProfessional ? [] : configItems),
    [isTempProfessional],
  )
  const showConfigAccordion = !archiveMode && visibleConfigItems.length > 0
  const isOnConfig = pathname.startsWith('/p/dashboard/config')
  const [settingsOpen, setSettingsOpen] = useState(isOnConfig)

  // Auto-expand when navigating into a config path
  useEffect(() => {
    if (isOnConfig) setSettingsOpen(true)
  }, [isOnConfig])

  function handleSettingsClick() {
    const sidebar = document.getElementById('dashboard-desktop-sidebar')
    const compact = sidebar?.dataset.compact === 'true'
    if (compact) {
      router.push(visibleConfigItems[0]?.href ?? '/p/dashboard/config/geral')
    } else {
      setSettingsOpen(o => !o)
    }
  }

  return (
    <div className="flex-1 min-h-0 overflow-y-auto flex flex-col">
      <nav className="p-3 space-y-1">
        {archiveMode ? (
          <Link
            href="/b/dashboard/professionals"
            className="mb-1 flex cursor-pointer items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium text-on-surface-variant transition-all hover:bg-surface-container-highest/50 hover:text-primary"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" />
            <span className="sidebar-label group-data-[compact=true]/sidebar-shell:hidden">Voltar à equipe</span>
          </Link>
        ) : null}
        {visibleNavItems.map((item) => {
          const active = isActive(pathname, item.href)
          const badgeCount = item.countKey ? countForItem(item.countKey) : 0
          const tierHint =
            item.href.includes('/financeiro') && showFinanceiroBasico
              ? 'Pro'
              : item.href.includes('/reports') && showRelatoriosPro
                ? 'Pro'
                : null
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`relative flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all ${
                active
                  ? 'bg-surface-container-lowest text-primary shadow-ambient'
                  : 'text-on-surface-variant hover:bg-surface-container-highest/50 hover:text-primary hover:translate-x-1'
              } group-data-[compact=true]/sidebar-shell:justify-center group-data-[compact=true]/sidebar-shell:px-3`}
              aria-label={
                badgeCount > 0 && item.countKey
                  ? `${item.label}, ${badgeCount} pendente${badgeCount === 1 ? '' : 's'}`
                  : undefined
              }
            >
              <span className="relative shrink-0">
                <item.icon className="w-4 h-4" />
                {badgeCount > 0 && item.countKey ? (
                  <SidebarNavCountBadge
                    count={badgeCount}
                    tone={item.countKey === 'checkIn' ? 'amber' : 'error'}
                    variant="icon"
                  />
                ) : null}
              </span>
              <span className="sidebar-label flex-1 group-data-[compact=true]/sidebar-shell:hidden">{item.label}</span>
              {tierHint ? <SidebarPlanTierHint label={tierHint} /> : null}
              {badgeCount > 0 && item.countKey ? (
                <SidebarNavCountBadge
                  count={badgeCount}
                  tone={item.countKey === 'checkIn' ? 'amber' : 'error'}
                  variant="inline"
                />
              ) : null}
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

        {/* Settings accordion trigger */}
        {showConfigAccordion && (
        <button
          type="button"
          onClick={handleSettingsClick}
          className={`cursor-pointer w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium transition-all ${
            isOnConfig
              ? 'bg-surface-container-lowest text-primary shadow-ambient'
              : 'text-on-surface-variant hover:bg-surface-container-highest/50 hover:text-primary hover:translate-x-1'
          } group-data-[compact=true]/sidebar-shell:justify-center group-data-[compact=true]/sidebar-shell:px-3`}
        >
          <Settings className="w-4 h-4 shrink-0" />
          <span className="sidebar-label flex-1 text-left group-data-[compact=true]/sidebar-shell:hidden">Configuração</span>
          <ChevronDown
            className={`sidebar-label w-4 h-4 shrink-0 transition-transform duration-200 group-data-[compact=true]/sidebar-shell:hidden ${
              settingsOpen ? 'rotate-180' : ''
            }`}
          />
        </button>
        )}

        {/* Settings accordion sub-items */}
        {showConfigAccordion && settingsOpen && (
          <div className="sidebar-label ml-3 pl-3 border-l border-outline/20 space-y-0.5 group-data-[compact=true]/sidebar-shell:hidden">
            {visibleConfigItems.map(({ href, label, desc, danger }) => {
              const active = isActive(pathname, href)
              const tierHint =
                href.includes('/compartilhamento') && showCompartilhamentoPro ? 'Pro' : null
              return (
                <Link
                  key={href}
                  href={href}
                  className={`flex flex-col px-3 py-2 rounded-xl text-sm font-medium transition-all ${
                    active
                      ? danger
                        ? 'bg-error-container/30 text-error'
                        : 'bg-surface-container-lowest text-primary shadow-ambient'
                      : danger
                        ? 'text-error hover:bg-error-container/20'
                        : 'text-on-surface-variant hover:bg-surface-container-highest/50 hover:text-primary hover:translate-x-1'
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-1.5 leading-tight">
                    <span className="min-w-0 truncate">{label}</span>
                    {tierHint ? <SidebarPlanTierHint label={tierHint} inline /> : null}
                  </span>
                  <span className={`text-[10px] leading-tight font-normal truncate ${
                    active ? 'opacity-75' : 'text-outline'
                  }`}>
                    {desc}
                  </span>
                </Link>
              )
            })}
          </div>
        )}
      </nav>
    </div>
  )
}
