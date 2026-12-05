'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { ChevronRight, LayoutDashboard } from 'lucide-react'
import {
  CLIENT_NAV_ITEMS,
  CLIENT_PAINEL_HREF,
  isClientNavItemActive,
  isClientPainelActive,
} from './client-nav-items'

type Props = {
  showProfessionalPanel: boolean
  /** Sem card sticky — uso no drawer mobile. */
  embedded?: boolean
}

export function ClientSidebarNav({ showProfessionalPanel, embedded = false }: Props) {
  const pathname = usePathname()
  const painelActive = isClientPainelActive(pathname)

  const nav = (
    <>
      <nav className="space-y-1" aria-label="Menu da área do cliente">
        {CLIENT_NAV_ITEMS.map((item) => {
          const active = isClientNavItemActive(pathname, item.href)

          if (item.comingSoon) {
            return (
              <span
                key={item.href}
                aria-disabled="true"
                className="flex cursor-not-allowed items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-on-surface-variant/70"
              >
                <item.icon className="h-4 w-4 shrink-0 opacity-60" />
                <span className="min-w-0 flex-1 truncate">{item.label}</span>
                <ComingSoonBadge />
              </span>
            )
          }

          return (
            <Link
              key={item.href}
              href={item.href}
              className={[
                'flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors',
                active
                  ? 'bg-primary/12 font-semibold text-primary ring-1 ring-primary/20 dark:bg-primary/18 dark:ring-primary/30'
                  : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface',
              ].join(' ')}
              aria-current={active ? 'page' : undefined}
            >
              <item.icon className="h-4 w-4 shrink-0" />
              <span className="min-w-0 flex-1 truncate">{item.label}</span>
            </Link>
          )
        })}
      </nav>

      {showProfessionalPanel ? (
        <div className="mt-4 border-t border-outline-variant/40 pt-4">
          <Link
            href={CLIENT_PAINEL_HREF}
            className={[
              'inline-flex w-full cursor-pointer items-center justify-between rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors',
              painelActive
                ? 'bg-primary-container text-on-primary-container ring-1 ring-primary/25'
                : 'bg-primary text-on-primary hover:opacity-92',
            ].join(' ')}
            aria-current={painelActive ? 'page' : undefined}
          >
            <span className="inline-flex items-center gap-2">
              <LayoutDashboard className="h-4 w-4" />
              Painel profissional
            </span>
            <ChevronRight className="h-4 w-4 opacity-80" />
          </Link>
        </div>
      ) : null}
    </>
  )

  if (embedded) {
    return nav
  }

  return (
    <div className="sticky top-4 rounded-3xl border border-outline-variant/55 bg-surface-container-lowest p-3 shadow-ambient dark:border-outline-variant/45 sm:top-6 sm:p-4">
      {nav}
    </div>
  )
}

function ComingSoonBadge() {
  return (
    <span className="shrink-0 rounded-full border border-outline-variant/50 bg-surface-container px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-on-surface-variant">
      Em breve
    </span>
  )
}
