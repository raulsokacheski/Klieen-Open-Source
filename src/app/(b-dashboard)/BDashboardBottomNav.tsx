'use client'

import Link from 'next/link'
import { useMemo } from 'react'
import { usePathname } from 'next/navigation'
import {
  BarChart2,
  Building2,
  CalendarClock,
  Home,
  Menu,
  UserCircle2,
  Wallet,
} from 'lucide-react'
import { useMobileNavOptional } from '@/components/dashboard/MobileNavContext'
import { GESTAO_HREF } from '@/lib/secretariado/gestao-routes'
import type { SecretariadoModuleKey } from '@/lib/secretariado/permissions'
import { filterNavItemsForSecretariado } from '@/lib/secretariado/nav-filter'
import { useBDashboardPermissions } from './BDashboardPermissionsContext'

type BottomNavItem = {
  href: string
  label: string
  icon: typeof Home
  moduleKey: SecretariadoModuleKey
}

/** Atalhos mobile do dono — configuração fina fica no menu lateral. */
const ownerItems: BottomNavItem[] = [
  { href: '/b/dashboard/home', label: 'Início', icon: Home, moduleKey: 'b_home' },
  { href: '/b/dashboard/locations', label: 'Unidades', icon: Building2, moduleKey: 'b_locations' },
  { href: '/b/dashboard/professionals', label: 'Equipe', icon: UserCircle2, moduleKey: 'b_professionals' },
]

/** Pool secretariado — até 3 atalhos + Menu. */
const secretariadoPool: BottomNavItem[] = [
  { href: '/b/dashboard/home', label: 'Início', icon: Home, moduleKey: 'b_home' },
  { href: GESTAO_HREF, label: 'Gestão', icon: CalendarClock, moduleKey: 'b_gestao' },
  { href: '/b/dashboard/reports', label: 'Relatórios', icon: BarChart2, moduleKey: 'b_reports' },
  { href: '/b/dashboard/financeiro', label: 'Financeiro', icon: Wallet, moduleKey: 'b_financeiro' },
  { href: '/b/dashboard/locations', label: 'Unidades', icon: Building2, moduleKey: 'b_locations' },
  { href: '/b/dashboard/professionals', label: 'Equipe', icon: UserCircle2, moduleKey: 'b_professionals' },
]

function isActive(pathname: string, href: string): boolean {
  if (href === GESTAO_HREF) {
    return pathname === GESTAO_HREF || pathname.startsWith(`${GESTAO_HREF}/`)
  }
  return pathname === href || pathname.startsWith(`${href}/`)
}

/**
 * Barra fixa inferior no mobile — atalhos filtrados pelas permissões do secretariado.
 */
export function BDashboardBottomNav() {
  const pathname = usePathname()
  const mobileNav = useMobileNavOptional()
  const { isSecretariado, permissions } = useBDashboardPermissions()

  const visibleItems = useMemo(() => {
    if (!isSecretariado || !permissions) return ownerItems
    return filterNavItemsForSecretariado(secretariadoPool, true, permissions).slice(0, 3)
  }, [isSecretariado, permissions])

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-40 border-t border-outline-variant/40 bg-surface-container-lowest shadow-ambient md:hidden pb-[env(safe-area-inset-bottom,0px)]"
      aria-label="Acesso rápido"
    >
      <div className="mx-auto flex max-w-3xl justify-around">
        {visibleItems.map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href)
          return (
            <Link
              key={href}
              href={href}
              className={[
                'flex min-w-0 flex-1 cursor-pointer flex-col items-center gap-0.5 px-1 py-2.5 text-xs font-medium transition-colors',
                active ? 'text-primary' : 'text-outline hover:text-primary',
              ].join(' ')}
              aria-current={active ? 'page' : undefined}
            >
              <Icon className="h-5 w-5 shrink-0" aria-hidden />
              <span className="truncate">{label}</span>
            </Link>
          )
        })}
        <button
          type="button"
          onClick={() => mobileNav?.open()}
          className={[
            'flex min-w-0 flex-1 cursor-pointer flex-col items-center gap-0.5 px-1 py-2.5 text-xs font-medium transition-colors',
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
