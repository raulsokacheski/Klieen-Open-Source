'use client'

import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useMemo, useState } from 'react'
import {
  Building2,
  ChevronDown,
  LayoutDashboard,
  MapPin,
  Plus,
  Star,
} from 'lucide-react'
import type { LocationNavSummary } from '@/lib/actions/locations'
import { useMobileNavOptional } from '@/components/dashboard/MobileNavContext'
import { isSidebarCompactForNavigation } from './sidebarInteraction'

const LOCATIONS_HREF = '/b/dashboard/locations'
const MAX_PREVIEW = 3

function sortForNav(locs: LocationNavSummary[]) {
  return [...locs].sort((a, b) => {
    if (a.is_main !== b.is_main) return a.is_main ? -1 : 1
    if (a.is_active !== b.is_active) return a.is_active ? -1 : 1
    return a.name.localeCompare(b.name, 'pt-BR')
  })
}

function isLocationsRoute(pathname: string) {
  return pathname === LOCATIONS_HREF || pathname.startsWith(`${LOCATIONS_HREF}/`)
}

function subLinkClass(active: boolean) {
  return `flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium transition-all min-w-0 ${
    active
      ? 'bg-surface-container-lowest text-primary shadow-ambient'
      : 'text-on-surface-variant hover:bg-surface-container-highest/50 hover:text-primary hover:translate-x-1'
  }`
}

interface Props {
  locations: LocationNavSummary[]
  navLinkClass: (active: boolean) => string
}

export function BDashboardLocationsNav({ locations, navLinkClass }: Props) {
  const pathname = usePathname()
  const router = useRouter()
  const searchParams = useSearchParams()
  const mobileNav = useMobileNavOptional()
  const closeMobileMenu = () => mobileNav?.close()
  const onLocations = isLocationsRoute(pathname)
  const [expanded, setExpanded] = useState(onLocations)
  const open = expanded

  const nova = searchParams.get('nova') === '1'
  const editingId = searchParams.get('unidade')
  const painelActive = onLocations && !nova && !editingId

  const sorted = useMemo(() => sortForNav(locations), [locations])
  const preview = sorted.slice(0, MAX_PREVIEW)
  const overflow = sorted.length - preview.length

  function handleToggle() {
    const compact = isSidebarCompactForNavigation()
    if (compact) {
      closeMobileMenu()
      router.push(LOCATIONS_HREF)
    } else {
      setExpanded(o => !o)
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={handleToggle}
        className={`cursor-pointer w-full ${navLinkClass(onLocations)}`}
      >
        <Building2 className="w-4 h-4 shrink-0" />
        <span className="sidebar-label flex-1 text-left group-data-[compact=true]/sidebar-shell:hidden">
          Unidades
        </span>
        {locations.length > 0 && (
          <span className="sidebar-label text-[10px] font-bold tabular-nums text-outline group-data-[compact=true]/sidebar-shell:hidden">
            {locations.length}
          </span>
        )}
        <ChevronDown
          className={`sidebar-label w-4 h-4 shrink-0 transition-transform duration-200 group-data-[compact=true]/sidebar-shell:hidden ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div className="sidebar-label ml-3 pl-3 border-l border-outline/20 space-y-0.5 group-data-[compact=true]/sidebar-shell:hidden">
          <Link href={LOCATIONS_HREF} onClick={closeMobileMenu} className={subLinkClass(painelActive)}>
            <LayoutDashboard className="w-4 h-4 shrink-0" />
            <span className="flex flex-col min-w-0">
              <span className="leading-tight truncate">Painel</span>
              <span className={`text-[10px] leading-tight font-normal truncate ${painelActive ? 'opacity-75' : 'text-outline'}`}>
                Visão geral e gestão
              </span>
            </span>
          </Link>

          <Link
            href={`${LOCATIONS_HREF}?nova=1`}
            onClick={closeMobileMenu}
            className={subLinkClass(onLocations && nova)}
          >
            <Plus className="w-4 h-4 shrink-0 text-primary" />
            <span className="flex flex-col min-w-0">
              <span className="leading-tight truncate font-semibold text-primary">Nova unidade</span>
              <span className={`text-[10px] leading-tight font-normal truncate ${nova ? 'opacity-75' : 'text-outline'}`}>
                Cadastrar filial ou sala
              </span>
            </span>
          </Link>

          {sorted.length > 0 ? (
            <>
              <p className="px-3 pt-2.5 pb-0.5 text-[10px] font-extrabold uppercase tracking-widest text-outline">
                Atalhos
              </p>
              <ul className="space-y-0.5" aria-label="Unidades cadastradas">
                {preview.map(loc => {
                  const active = onLocations && editingId === loc.id
                  return (
                    <li key={loc.id}>
                      <Link
                        href={`${LOCATIONS_HREF}?unidade=${loc.id}`}
                        onClick={closeMobileMenu}
                        title={loc.name}
                        className={`${subLinkClass(active)} py-1.5`}
                      >
                        <MapPin
                          className={`w-3.5 h-3.5 shrink-0 ${
                            loc.is_active ? 'text-primary' : 'text-outline-variant'
                          }`}
                          aria-hidden
                        />
                        <span className="min-w-0 flex-1 truncate leading-tight">{loc.name}</span>
                        {loc.is_main && (
                          <Star
                            className="w-3 h-3 shrink-0 text-amber-500"
                            fill="currentColor"
                            aria-label="Principal"
                          />
                        )}
                      </Link>
                    </li>
                  )
                })}
              </ul>
              {overflow > 0 && (
                <Link
                  href={LOCATIONS_HREF}
                  onClick={closeMobileMenu}
                  className="block px-3 py-1.5 text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                >
                  +{overflow} no painel
                </Link>
              )}
            </>
          ) : (
            <p className="px-3 py-2 text-[11px] text-on-surface-variant/80 leading-snug">
              Nenhuma unidade ainda. Use <strong className="text-on-surface">Nova unidade</strong> acima.
            </p>
          )}
        </div>
      )}
    </>
  )
}
