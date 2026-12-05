'use client'

import Link from 'next/link'
import { useMemo } from 'react'
import { usePathname } from 'next/navigation'
import { CalendarDays, CalendarRange, Menu, UserCheck, Users } from 'lucide-react'
import { useMobileNavOptional } from '@/components/dashboard/MobileNavContext'
import { useLinkedDelegationNav } from './LinkedDelegationNavContext'
import { useProfessionalFilter } from './ProfessionalFilterContext'
import { usePDashboardNavCounts } from './PDashboardNavCountsContext'
import type { SecretariadoModuleKey } from '@/lib/secretariado/permissions'
import { filterNavItemsForSecretariado } from '@/lib/secretariado/nav-filter'

/** Atalhos mobile — fluxos do dia + menu completo no drawer. */
const baseItems = [
  { href: '/p/dashboard/agenda', label: 'Agenda', shortLabel: 'Agenda', icon: CalendarDays, moduleKey: 'p_agenda' as SecretariadoModuleKey, countKey: null as null },
  { href: '/p/dashboard/consultas', label: 'Consultas', shortLabel: 'Consultas', icon: CalendarRange, moduleKey: 'p_consultas' as SecretariadoModuleKey, countKey: null as null },
  { href: '/p/dashboard/check-in', label: 'Check-in', shortLabel: 'Check-in', icon: UserCheck, moduleKey: 'p_check_in' as SecretariadoModuleKey, countKey: 'checkIn' as const },
  { href: '/p/dashboard/patients', label: 'Meus Pacientes', shortLabel: 'Pacientes', icon: Users, moduleKey: 'p_patients' as SecretariadoModuleKey, countKey: null as null },
] as const

function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`)
}

function BottomNavCountBadge({
  count,
  tone,
}: {
  count: number
  tone: 'amber' | 'error'
}) {
  const label = count > 99 ? '99+' : String(count)
  const toneClass =
    tone === 'amber'
      ? 'bg-amber-500 text-amber-950'
      : 'bg-error text-on-error'

  return (
    <span
      className={`absolute -right-2 -top-1.5 min-w-[1.125rem] rounded-full px-1 py-0.5 text-center text-[10px] font-bold leading-none tabular-nums ${toneClass}`}
      aria-hidden
    >
      {label}
    </span>
  )
}

export function PDashboardBottomNav() {
  const pathname = usePathname()
  const mobileNav = useMobileNavOptional()
  const { isTempProfessional, secretariadoPermissions } = useLinkedDelegationNav()
  const { archiveMode, archivePatientsPath } = useProfessionalFilter()
  const { waitingCheckInCount } = usePDashboardNavCounts()

  const countForItem = (countKey: 'checkIn' | null): number => {
    if (countKey === 'checkIn') return waitingCheckInCount
    return 0
  }

  const visibleItems = useMemo(() => {
    if (archiveMode) {
      if (isTempProfessional) return []
      return [
        {
          href: archivePatientsPath ?? '/p/dashboard/patients',
          label: 'Pacientes',
          shortLabel: 'Pacientes',
          icon: Users,
          moduleKey: 'p_patients' as SecretariadoModuleKey,
          countKey: null as null,
        },
      ]
    }

    const filtered = filterNavItemsForSecretariado(
      [...baseItems],
      isTempProfessional,
      secretariadoPermissions,
    )
    return filtered
  }, [
    archiveMode,
    archivePatientsPath,
    isTempProfessional,
    secretariadoPermissions,
  ])

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-40 border-t border-outline-variant/40 bg-surface-container-lowest shadow-ambient md:hidden pb-[env(safe-area-inset-bottom,0px)]"
      aria-label="Acesso rápido"
    >
      <div className="mx-auto flex max-w-3xl justify-around">
        {visibleItems.map(({ href, label, shortLabel, icon: Icon, countKey }) => {
          const active = isActive(pathname, href)
          const badgeCount = countKey ? countForItem(countKey) : 0
          const displayLabel = shortLabel ?? label
          return (
            <Link
              key={href}
              href={href}
              className={[
                'relative flex min-w-0 flex-1 cursor-pointer flex-col items-center gap-0.5 px-0.5 py-2.5 text-[10px] font-medium transition-colors sm:px-1 sm:text-xs',
                active ? 'text-primary' : 'text-outline hover:text-primary',
              ].join(' ')}
              aria-current={active ? 'page' : undefined}
              aria-label={
                badgeCount > 0 && countKey
                  ? `${label}, ${badgeCount} pendente${badgeCount === 1 ? '' : 's'}`
                  : label
              }
            >
              <span className="relative">
                <Icon className="h-5 w-5 shrink-0" aria-hidden />
                {badgeCount > 0 && countKey ? (
                  <BottomNavCountBadge
                    count={badgeCount}
                    tone={countKey === 'checkIn' ? 'amber' : 'error'}
                  />
                ) : null}
              </span>
              <span className="max-w-full truncate">{displayLabel}</span>
            </Link>
          )
        })}

        <button
          type="button"
          onClick={() => mobileNav?.open()}
          className={[
            'flex min-w-0 flex-1 cursor-pointer flex-col items-center gap-0.5 px-0.5 py-2.5 text-[10px] font-medium transition-colors sm:px-1 sm:text-xs',
            mobileNav?.isOpen ? 'text-primary' : 'text-outline hover:text-primary',
          ].join(' ')}
          aria-label="Abrir menu completo"
        >
          <Menu className="h-5 w-5 shrink-0" aria-hidden />
          Menu
        </button>
      </div>
    </nav>
  )
}
