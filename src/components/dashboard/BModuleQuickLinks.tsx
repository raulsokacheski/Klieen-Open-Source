'use client'

import Link from 'next/link'
import { useMemo } from 'react'
import {
  Building2,
  BriefcaseBusiness,
  UserCircle2,
  CalendarClock,
  type LucideIcon,
} from 'lucide-react'
import { useBDashboardPermissions } from '@/app/(b-dashboard)/BDashboardPermissionsContext'
import { filterNavItemsForSecretariado } from '@/lib/secretariado/nav-filter'

export type BModuleQuickLinksContext = 'locations' | 'services' | 'professionals' | 'records'

type QuickItem = {
  id: string
  href: string
  label: string
  desc: string
  icon: LucideIcon
}

const ITEMS: QuickItem[] = [
  {
    id: 'locations',
    href: '/b/dashboard/locations',
    label: 'Unidades',
    desc: 'Endereços e filiais',
    icon: Building2,
  },
  {
    id: 'services',
    href: '/b/dashboard/services',
    label: 'Serviços',
    desc: 'Duração e preços',
    icon: BriefcaseBusiness,
  },
  {
    id: 'professionals',
    href: '/b/dashboard/professionals',
    label: 'Equipe',
    desc: 'Perfis e convites',
    icon: UserCircle2,
  },
  {
    id: 'gestao',
    href: '/b/dashboard/professionals/agenda-e-prontuario',
    label: 'Gestão',
    desc: 'Horários, serviços e prontuário',
    icon: CalendarClock,
  },
]

const EXCLUDE: Record<Exclude<BModuleQuickLinksContext, 'records'>, string[]> = {
  locations: ['locations'],
  services: ['services'],
  professionals: ['professionals'],
}

function linksForContext(context: BModuleQuickLinksContext): QuickItem[] {
  if (context === 'records') {
    return ITEMS.filter((item) => item.id === 'gestao')
  }
  return ITEMS.filter((item) => !EXCLUDE[context].includes(item.id))
}

/**
 * Atalhos para módulos relacionados (mobile). No desktop a navegação lateral cobre o mesmo.
 */
export function BModuleQuickLinks({ context }: { context: BModuleQuickLinksContext }) {
  const { isSecretariado, permissions } = useBDashboardPermissions()

  const links = useMemo(() => {
    const base = linksForContext(context)
    return filterNavItemsForSecretariado(base, isSecretariado, permissions)
  }, [context, isSecretariado, permissions])

  if (links.length === 0) return null

  const blurb =
    context === 'records'
      ? 'Associar modelos de prontuário aos profissionais'
      : 'Locais relacionados no painel'

  return (
    <section
      className="md:hidden mt-5 rounded-2xl border border-outline-variant/30 dark:border-outline-variant/30 bg-surface-container-low/50 dark:bg-surface-container-low/50 px-3 py-3.5"
      aria-label="Acesso rápido a outras áreas"
    >
      <p className="text-[10px] font-bold uppercase tracking-widest text-outline dark:text-outline">
        Acesso rápido
      </p>
      <p className="text-xs text-on-surface-variant dark:text-on-surface-variant mt-1 mb-3 leading-snug">
        {blurb}
      </p>
      <ul className="flex flex-col gap-2">
        {links.map(({ id, href, label, desc, icon: Icon }) => (
          <li key={id}>
            <Link
              href={href}
              className="flex items-center gap-3 rounded-xl border border-outline-variant/25 dark:border-outline-variant/25 bg-surface-container-lowest dark:bg-surface-container-lowest px-3 py-2.5 transition-colors hover:border-primary/35 hover:bg-primary/5 dark:hover:bg-primary/10 cursor-pointer"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/10 dark:bg-primary/15 text-primary dark:text-primary">
                <Icon className="h-4 w-4" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-on-surface dark:text-on-surface">
                  {label}
                </span>
                <span className="block text-[11px] text-on-surface-variant dark:text-on-surface-variant leading-snug mt-0.5">
                  {desc}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
