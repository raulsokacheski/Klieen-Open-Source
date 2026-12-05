'use client'

import Link from 'next/link'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { useMemo, useState } from 'react'
import {
  ChevronDown,
  ClipboardList,
  LayoutDashboard,
  Plus,
} from 'lucide-react'
import type { ProntuarioSchemaNavSummary } from '@/lib/actions/prontuario'
import { useMobileNavOptional } from '@/components/dashboard/MobileNavContext'
import { SidebarPlanTierHint } from '@/components/plans/SidebarPlanTierHint'
import { isSidebarCompactForNavigation } from './sidebarInteraction'

const RECORDS_HREF = '/b/dashboard/records'
const MAX_PREVIEW = 3

function sortForNav(schemas: ProntuarioSchemaNavSummary[]) {
  return [...schemas].sort((a, b) => {
    if (a.is_active !== b.is_active) return a.is_active ? -1 : 1
    return a.name.localeCompare(b.name, 'pt-BR')
  })
}

function isRecordsRoute(pathname: string) {
  return pathname === RECORDS_HREF || pathname.startsWith(`${RECORDS_HREF}/`)
}

function subLinkClass(active: boolean) {
  return `flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm font-medium transition-all min-w-0 ${
    active
      ? 'bg-surface-container-lowest text-primary shadow-ambient'
      : 'text-on-surface-variant hover:bg-surface-container-highest/50 hover:text-primary hover:translate-x-1'
  }`
}

interface Props {
  schemas: ProntuarioSchemaNavSummary[]
  navLinkClass: (active: boolean) => string
  canWriteProntuario?: boolean
}

export function BDashboardRecordsNav({ schemas, navLinkClass, canWriteProntuario = true }: Props) {
  const pathname = usePathname()
  const router = useRouter()
  const searchParams = useSearchParams()
  const mobileNav = useMobileNavOptional()
  const closeMobileMenu = () => mobileNav?.close()
  const onRecords = isRecordsRoute(pathname)
  const [expanded, setExpanded] = useState(onRecords)
  const open = expanded

  const nova = searchParams.get('nova') === '1'
  const editingId = searchParams.get('ficha')
  const painelActive = onRecords && !nova && !editingId

  const sorted = useMemo(() => sortForNav(schemas), [schemas])
  const preview = sorted.slice(0, MAX_PREVIEW)
  const overflow = sorted.length - preview.length

  function handleToggle() {
    const compact = isSidebarCompactForNavigation()
    if (compact) {
      closeMobileMenu()
      router.push(RECORDS_HREF)
    } else {
      setExpanded(o => !o)
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={handleToggle}
        className={`cursor-pointer w-full ${navLinkClass(onRecords)}`}
      >
        <ClipboardList className="w-4 h-4 shrink-0" />
        <span className="sidebar-label flex-1 text-left group-data-[compact=true]/sidebar-shell:hidden">
          Fichas
        </span>
        {schemas.length > 0 && (
          <span className="sidebar-label text-[10px] font-bold tabular-nums text-outline group-data-[compact=true]/sidebar-shell:hidden">
            {schemas.length}
          </span>
        )}
        {!canWriteProntuario ? <SidebarPlanTierHint label="Pro" /> : null}
        <ChevronDown
          className={`sidebar-label w-4 h-4 shrink-0 transition-transform duration-200 group-data-[compact=true]/sidebar-shell:hidden ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div className="sidebar-label ml-3 space-y-0.5 border-l border-outline/20 pl-3 group-data-[compact=true]/sidebar-shell:hidden">
          <Link href={RECORDS_HREF} onClick={closeMobileMenu} className={subLinkClass(painelActive)}>
            <LayoutDashboard className="w-4 h-4 shrink-0" />
            <span className="flex min-w-0 flex-col">
              <span className="truncate leading-tight">Painel</span>
              <span
                className={`truncate text-[10px] font-normal leading-tight ${painelActive ? 'opacity-75' : 'text-outline'}`}
              >
                Modelos de prontuário
              </span>
            </span>
          </Link>

          <Link
            href={`${RECORDS_HREF}?nova=1`}
            onClick={closeMobileMenu}
            className={subLinkClass(onRecords && nova)}
          >
            <Plus className="w-4 h-4 shrink-0 text-primary" />
            <span className="flex min-w-0 flex-col">
              <span className="flex min-w-0 items-center gap-1.5 font-semibold leading-tight text-primary">
                <span className="min-w-0 truncate">Nova ficha</span>
                {!canWriteProntuario ? <SidebarPlanTierHint label="Pro" inline /> : null}
              </span>
              <span
                className={`truncate text-[10px] font-normal leading-tight ${nova ? 'opacity-75' : 'text-outline'}`}
              >
                Criar modelo
              </span>
            </span>
          </Link>

          {sorted.length > 0 ? (
            <>
              <p className="px-3 pb-0.5 pt-2.5 text-[10px] font-extrabold uppercase tracking-widest text-outline">
                Atalhos
              </p>
              <ul className="space-y-0.5" aria-label="Fichas cadastradas">
                {preview.map(s => {
                  const active = onRecords && editingId === s.id
                  return (
                    <li key={s.id}>
                      <Link
                        href={`${RECORDS_HREF}?ficha=${s.id}`}
                        onClick={closeMobileMenu}
                        title={s.name}
                        className={`${subLinkClass(active)} py-1.5`}
                      >
                        <span
                          className="h-2.5 w-2.5 shrink-0 rounded-full"
                          style={{ backgroundColor: s.color }}
                          aria-hidden
                        />
                        <span className="min-w-0 flex-1 truncate leading-tight">{s.name}</span>
                      </Link>
                    </li>
                  )
                })}
              </ul>
              {overflow > 0 && (
                <Link
                  href={RECORDS_HREF}
                  onClick={closeMobileMenu}
                  className="block cursor-pointer px-3 py-1.5 text-[11px] font-semibold text-primary hover:underline"
                >
                  +{overflow} no painel
                </Link>
              )}
            </>
          ) : (
            <p className="px-3 py-2 text-[11px] leading-snug text-on-surface-variant/80">
              Nenhuma ficha ainda. Use <strong className="text-on-surface">Nova ficha</strong> acima.
            </p>
          )}
        </div>
      )}
    </>
  )
}
