'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { CalendarDays, Clock, Eye, LayoutDashboard, Menu } from 'lucide-react'
import { useMobileNavOptional } from '@/components/dashboard/MobileNavContext'
import { CLIENT_PAINEL_HREF, isClientNavItemActive, isClientPainelActive } from './client-nav-items'

const QUICK_ITEMS = [
  { href: '/home', label: 'Início', icon: Eye },
  { href: '/home/appointments', label: 'Consultas', icon: CalendarDays },
  { href: '/home/history', label: 'Histórico', icon: Clock },
] as const

type Props = {
  showProfessionalPanel: boolean
  pendingInviteCount?: number
}

export function ClientBottomNav({ showProfessionalPanel, pendingInviteCount = 0 }: Props) {
  const pathname = usePathname()
  const mobileNav = useMobileNavOptional()
  const painelActive = isClientPainelActive(pathname)

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-40 border-t border-outline-variant/55 bg-surface-container-lowest/95 shadow-[0_-4px_24px_rgba(0,0,0,0.06)] backdrop-blur-md dark:border-outline-variant/45 dark:bg-surface-container-lowest/90 dark:shadow-[0_-4px_24px_rgba(0,0,0,0.35)] lg:hidden pb-[env(safe-area-inset-bottom,0px)]"
      aria-label="Navegação principal"
    >
      <div className="mx-auto flex max-w-lg items-stretch justify-around px-0.5">
        {QUICK_ITEMS.map(({ href, label, icon: Icon }) => {
          const active = isClientNavItemActive(pathname, href)
          const showInviteBadge = href === '/home' && pendingInviteCount > 0
          return (
            <Link
              key={href}
              href={href}
              className={[
                'relative flex min-w-0 flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 px-0.5 py-2 text-[10px] font-medium leading-tight transition-colors sm:py-2.5 sm:text-xs',
                active ? 'font-semibold text-primary' : 'text-on-surface-variant hover:text-primary',
              ].join(' ')}
              aria-current={active ? 'page' : undefined}
            >
              {active ? (
                <span
                  className="absolute top-1 h-0.5 w-8 max-w-[70%] rounded-full bg-primary"
                  aria-hidden
                />
              ) : null}
              <span className="relative">
                <Icon className="h-5 w-5 shrink-0" aria-hidden />
                {showInviteBadge ? (
                  <span className="absolute -right-1.5 -top-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-error px-0.5 text-[8px] font-bold leading-none text-on-error">
                    {pendingInviteCount > 9 ? '9+' : pendingInviteCount}
                  </span>
                ) : null}
              </span>
              <span className="max-w-[4rem] truncate text-center">{label}</span>
            </Link>
          )
        })}

        {showProfessionalPanel ? (
          <Link
            href={CLIENT_PAINEL_HREF}
            className={[
              'relative flex min-w-0 flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 px-0.5 py-2 text-[10px] font-medium leading-tight transition-colors sm:py-2.5 sm:text-xs',
              painelActive ? 'font-semibold text-primary' : 'text-on-surface-variant hover:text-primary',
            ].join(' ')}
            aria-current={painelActive ? 'page' : undefined}
          >
            {painelActive ? (
              <span
                className="absolute top-1 h-0.5 w-8 max-w-[70%] rounded-full bg-primary"
                aria-hidden
              />
            ) : null}
            <LayoutDashboard className="h-5 w-5 shrink-0" aria-hidden />
            <span className="max-w-[4rem] truncate text-center">Painel</span>
          </Link>
        ) : (
          <button
            type="button"
            onClick={() => mobileNav?.open()}
            className={[
              'relative flex min-w-0 flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 px-0.5 py-2 text-[10px] font-medium leading-tight transition-colors sm:py-2.5 sm:text-xs',
              mobileNav?.isOpen ? 'font-semibold text-primary' : 'text-on-surface-variant hover:text-primary',
            ].join(' ')}
            aria-label="Abrir menu completo"
            aria-expanded={mobileNav?.isOpen}
            aria-controls="dashboard-mobile-nav-panel"
          >
            <span className="relative">
              <Menu className="h-5 w-5 shrink-0" aria-hidden />
              {pendingInviteCount > 0 ? (
                <span className="absolute -right-1.5 -top-1 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-error px-0.5 text-[8px] font-bold leading-none text-on-error">
                  {pendingInviteCount > 9 ? '9+' : pendingInviteCount}
                </span>
              ) : null}
            </span>
            <span className="max-w-[4rem] truncate text-center">Menu</span>
          </button>
        )}
      </div>
    </nav>
  )
}
