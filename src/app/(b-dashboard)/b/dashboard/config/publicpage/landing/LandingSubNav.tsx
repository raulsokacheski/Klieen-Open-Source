'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Palette, Type, ListOrdered, Images, Film, type LucideIcon } from 'lucide-react'
import { SidebarPlanTierHint } from '@/components/plans/SidebarPlanTierHint'
import { usePlanFeature } from '@/components/plans/PlanCapabilitiesContext'

export interface LandingSubNavItem {
  href: string
  label: string
  Icon: LucideIcon
}

/** Definido no client: ícones Lucide não podem ser serializados a partir de Server Components. */
const LANDING_SUB_NAV_ITEMS: LandingSubNavItem[] = [
  { href: '/b/dashboard/config/publicpage/landing/aparencia', label: 'Aparência', Icon: Palette },
  { href: '/b/dashboard/config/publicpage/landing/textos', label: 'Textos', Icon: Type },
  { href: '/b/dashboard/config/publicpage/landing/secoes', label: 'Seções', Icon: ListOrdered },
  { href: '/b/dashboard/config/publicpage/landing/galeria', label: 'Galeria', Icon: Images },
  { href: '/b/dashboard/config/publicpage/landing/videos', label: 'Vídeos', Icon: Film },
]

export function LandingSubNav() {
  const pathname = usePathname()
  const canLandingCustomize = usePlanFeature('landing_customization')

  return (
    <div className="space-y-2">
      <p className="hidden min-w-0 items-center gap-2 px-1 text-sm font-bold text-on-surface lg:flex">
        Landing Page
        {!canLandingCustomize ? <SidebarPlanTierHint label="Pro" inline /> : null}
      </p>
      <nav
      className="w-full max-w-full rounded-2xl border border-outline-variant/40 bg-surface-container-lowest shadow-[0_4px_12px_rgba(0,80,97,0.04)] overscroll-x-contain touch-pan-x [-webkit-overflow-scrolling:touch]"
      aria-label="Configurações da Landing Page"
    >
      <div className="flex w-full min-w-0 items-stretch gap-1 p-1.5 sm:inline-flex sm:min-w-max sm:w-auto">
        {LANDING_SUB_NAV_ITEMS.map(({ href, label, Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`)
          return (
            <Link
              key={href}
              href={href}
              className={[
                'flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1.5 py-2 text-center transition-colors cursor-pointer sm:flex-initial sm:flex-row sm:gap-2 sm:px-3 sm:py-2 sm:text-left',
                active
                  ? 'bg-primary/12 text-primary shadow-[0_2px_8px_rgba(0,80,97,0.1)]'
                  : 'text-on-surface-variant hover:bg-primary/5 hover:text-primary',
              ].join(' ')}
              aria-current={active ? 'page' : undefined}
            >
              <Icon className="h-4 w-4 shrink-0 opacity-90" aria-hidden />
              <span className="text-[10px] font-semibold leading-tight sm:text-xs">{label}</span>
            </Link>
          )
        })}
      </div>
    </nav>
    </div>
  )
}
