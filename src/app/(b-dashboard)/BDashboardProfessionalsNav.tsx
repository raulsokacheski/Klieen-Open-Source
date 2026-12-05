'use client'

import Image from 'next/image'
import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useMemo, useState } from 'react'
import {
  ChevronDown,
  LayoutDashboard,
  Plus,
  UserCircle2,
} from 'lucide-react'
import { getInitials } from '@/app/(dashboard)/p/dashboard/home/home-format'
import type { ProfessionalNavSummary } from '@/lib/actions/professionals'
import { isGestaoRoute } from '@/lib/secretariado/gestao-routes'
import { useMobileNavOptional } from '@/components/dashboard/MobileNavContext'
import { SidebarPlanTierHint } from '@/components/plans/SidebarPlanTierHint'
import { isSidebarCompactForNavigation } from './sidebarInteraction'

const PROFESSIONALS_HREF = '/b/dashboard/professionals'
const MAX_PREVIEW = 3

function sortForNav(profs: ProfessionalNavSummary[]) {
  return [...profs].sort((a, b) => {
    if (a.is_active !== b.is_active) return a.is_active ? -1 : 1
    return a.name.localeCompare(b.name, 'pt-BR')
  })
}

function isProfessionalsRoute(pathname: string) {
  return pathname === PROFESSIONALS_HREF || pathname.startsWith(`${PROFESSIONALS_HREF}/`)
}

function isProfessionalsAccordionRoute(pathname: string) {
  return isProfessionalsRoute(pathname) && !isGestaoRoute(pathname)
}

function subLinkClass(active: boolean) {
  return `flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium transition-all min-w-0 ${
    active
      ? 'bg-surface-container-lowest text-primary shadow-ambient'
      : 'text-on-surface-variant hover:bg-surface-container-highest/50 hover:text-primary hover:translate-x-1'
  }`
}

function ProfessionalNavAvatar({
  name,
  avatarUrl,
  isActive,
}: {
  name: string
  avatarUrl: string | null
  isActive: boolean
}) {
  const url = avatarUrl?.trim() || null
  return (
    <span
      className={`relative flex h-7 w-7 shrink-0 overflow-hidden rounded-full ring-1 ${
        isActive ? 'ring-primary/35' : 'ring-outline-variant/40'
      } ${!isActive ? 'opacity-75' : ''}`}
      aria-hidden
    >
      {url ? (
        <Image src={url} alt="" width={28} height={28} className="h-full w-full object-cover" unoptimized />
      ) : (
        <span className="flex h-full w-full items-center justify-center bg-primary/15 text-[10px] font-bold text-primary">
          {getInitials(name)}
        </span>
      )}
    </span>
  )
}

interface Props {
  professionals: ProfessionalNavSummary[]
  navLinkClass: (active: boolean) => string
  /** Plano Pro+ permite convidar/cadastrar mais profissionais. */
  canInviteProfessionals?: boolean
}

export function BDashboardProfessionalsNav({
  professionals,
  navLinkClass,
  canInviteProfessionals = true,
}: Props) {
  const pathname = usePathname()
  const router = useRouter()
  const searchParams = useSearchParams()
  const mobileNav = useMobileNavOptional()
  const closeMobileMenu = () => mobileNav?.close()
  const onProfessionals = isProfessionalsAccordionRoute(pathname)
  const [expanded, setExpanded] = useState(onProfessionals)
  const open = expanded

  const nova = searchParams.get('nova') === '1'
  const editingId = searchParams.get('profissional')
  const equipeActive = pathname === PROFESSIONALS_HREF && !nova && !editingId

  const sorted = useMemo(() => sortForNav(professionals), [professionals])
  const preview = sorted.slice(0, MAX_PREVIEW)
  const overflow = sorted.length - preview.length

  function handleToggle() {
    const compact = isSidebarCompactForNavigation()
    if (compact) {
      closeMobileMenu()
      router.push(PROFESSIONALS_HREF)
    } else {
      setExpanded((o) => !o)
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={handleToggle}
        className={`cursor-pointer w-full ${navLinkClass(onProfessionals)}`}
      >
        <UserCircle2 className="w-4 h-4 shrink-0" />
        <span className="sidebar-label flex-1 text-left group-data-[compact=true]/sidebar-shell:hidden">
          Profissionais
        </span>
        {professionals.length > 0 && (
          <span className="sidebar-label text-[10px] font-bold tabular-nums text-outline group-data-[compact=true]/sidebar-shell:hidden">
            {professionals.length}
          </span>
        )}
        {!canInviteProfessionals ? <SidebarPlanTierHint label="Pro" /> : null}
        <ChevronDown
          className={`sidebar-label w-4 h-4 shrink-0 transition-transform duration-200 group-data-[compact=true]/sidebar-shell:hidden ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div className="sidebar-label ml-3 pl-3 border-l border-outline/20 space-y-0.5 group-data-[compact=true]/sidebar-shell:hidden">
          <Link
            href={PROFESSIONALS_HREF}
            onClick={closeMobileMenu}
            className={subLinkClass(equipeActive)}
          >
            <LayoutDashboard className="w-4 h-4 shrink-0" />
            <span className="flex flex-col min-w-0">
              <span className="leading-tight truncate">Equipe</span>
              <span
                className={`text-[10px] leading-tight font-normal truncate ${
                  equipeActive ? 'opacity-75' : 'text-outline'
                }`}
              >
                Painel e cadastros
              </span>
            </span>
          </Link>

          <Link
            href={`${PROFESSIONALS_HREF}?nova=1`}
            onClick={closeMobileMenu}
            className={subLinkClass(onProfessionals && nova)}
          >
            <Plus className="w-4 h-4 shrink-0 text-primary" />
            <span className="flex flex-col min-w-0">
              <span className="flex min-w-0 items-center gap-1.5 font-semibold leading-tight text-primary">
                <span className="min-w-0 truncate">Novo profissional</span>
                {!canInviteProfessionals ? <SidebarPlanTierHint label="Pro" inline /> : null}
              </span>
              <span
                className={`text-[10px] leading-tight font-normal truncate ${
                  nova ? 'opacity-75' : 'text-outline'
                }`}
              >
                Cadastrar na equipe
              </span>
            </span>
          </Link>

          {sorted.length > 0 ? (
            <>
              <p className="px-3 pt-2.5 pb-0.5 text-[10px] font-extrabold uppercase tracking-widest text-outline">
                Atalhos
              </p>
              <ul className="space-y-0.5" aria-label="Profissionais cadastrados">
                {preview.map((prof) => {
                  const active = pathname === PROFESSIONALS_HREF && editingId === prof.id
                  return (
                    <li key={prof.id}>
                      <Link
                        href={`${PROFESSIONALS_HREF}?profissional=${prof.id}`}
                        onClick={closeMobileMenu}
                        title={prof.name}
                        className={`${subLinkClass(active)} py-1.5`}
                      >
                        <ProfessionalNavAvatar
                          name={prof.name}
                          avatarUrl={prof.avatar_url}
                          isActive={prof.is_active}
                        />
                        <span className="min-w-0 flex-1 truncate leading-tight">{prof.name}</span>
                      </Link>
                    </li>
                  )
                })}
              </ul>
              {overflow > 0 && (
                <Link
                  href={PROFESSIONALS_HREF}
                  onClick={closeMobileMenu}
                  className="block px-3 py-1.5 text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                >
                  +{overflow} no painel
                </Link>
              )}
            </>
          ) : (
            <p className="px-3 py-2 text-[11px] text-on-surface-variant/80 leading-snug">
              Nenhum profissional ainda. Use <strong className="text-on-surface">Novo profissional</strong> acima.
            </p>
          )}
        </div>
      )}
    </>
  )
}

export { GESTAO_HREF, isGestaoRoute } from '@/lib/secretariado/gestao-routes'
