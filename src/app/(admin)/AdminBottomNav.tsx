'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { CalendarDays, LayoutDashboard, LifeBuoy, Menu, Users } from 'lucide-react'

const items = [
  { href: '/admin/dashboard', label: 'Visão geral', icon: LayoutDashboard },
  { href: '/admin/contas', label: 'Contas', icon: Users },
  { href: '/admin/bookings', label: 'Reservas', icon: CalendarDays },
  { href: '/admin/tickets', label: 'Tickets', icon: LifeBuoy },
] as const

function isActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`)
}

type Props = {
  onOpenFullMenu: () => void
  fullMenuOpen: boolean
}

export function AdminBottomNav({ onOpenFullMenu, fullMenuOpen }: Props) {
  const pathname = usePathname()

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-40 border-t border-outline-variant/40 bg-surface-container-lowest pb-[env(safe-area-inset-bottom,0px)] shadow-ambient md:hidden"
      aria-label="Acesso rápido admin"
    >
      <div className="mx-auto flex max-w-3xl justify-around">
        {items.map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href)
          return (
            <Link
              key={href}
              href={href}
              className={[
                'flex min-w-0 flex-1 cursor-pointer flex-col items-center gap-0.5 px-1 py-2.5 text-[11px] font-medium leading-tight transition-colors sm:text-xs',
                active ? 'text-primary' : 'text-outline hover:text-primary',
              ].join(' ')}
              aria-current={active ? 'page' : undefined}
            >
              <Icon className="h-5 w-5 shrink-0" aria-hidden />
              <span className="max-w-[4.5rem] truncate text-center">{label}</span>
            </Link>
          )
        })}

        <button
          type="button"
          onClick={onOpenFullMenu}
          className={[
            'flex min-w-0 flex-1 cursor-pointer flex-col items-center gap-0.5 px-1 py-2.5 text-[11px] font-medium leading-tight transition-colors sm:text-xs',
            fullMenuOpen ? 'text-primary' : 'text-outline hover:text-primary',
          ].join(' ')}
          aria-label="Abrir menu completo"
          aria-expanded={fullMenuOpen}
          aria-controls="admin-mobile-nav-panel"
        >
          <Menu className="h-5 w-5 shrink-0" aria-hidden />
          <span className="max-w-[4.5rem] truncate text-center">Menu</span>
        </button>
      </div>
    </nav>
  )
}
