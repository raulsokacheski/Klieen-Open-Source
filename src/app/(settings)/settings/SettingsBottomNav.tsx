'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Home, Menu, Settings2, User, UserCog } from 'lucide-react'
import { useMobileNavOptional } from '@/components/dashboard/MobileNavContext'

const QUICK_ITEMS = [
  { href: '/home', label: 'Início', icon: Home },
  { href: '/settings/geral', label: 'Geral', icon: Settings2 },
  { href: '/settings/perfil', label: 'Perfil', icon: User },
  { href: '/settings/conta', label: 'Conta', icon: UserCog },
] as const

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`)
}

export function SettingsBottomNav() {
  const pathname = usePathname()
  const mobileNav = useMobileNavOptional()

  return (
    <nav
      className="fixed bottom-0 left-0 right-0 z-40 border-t border-outline-variant/55 bg-surface-container-lowest/95 shadow-[0_-4px_24px_rgba(0,0,0,0.06)] backdrop-blur-md dark:border-outline-variant/45 dark:bg-surface-container-lowest/90 md:hidden pb-[env(safe-area-inset-bottom,0px)]"
      aria-label="Navegação de configurações"
    >
      <div className="mx-auto flex max-w-xl items-stretch justify-around px-0.5">
        {QUICK_ITEMS.map(({ href, label, icon: Icon }) => {
          const active = isActive(pathname, href)
          return (
            <Link
              key={href}
              href={href}
              className={[
                'relative flex min-w-0 flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 px-0.5 py-2.5 text-xs font-medium transition-colors',
                active ? 'text-primary' : 'text-on-surface-variant hover:text-primary',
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
            'flex min-w-0 flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 px-0.5 py-2.5 text-xs font-medium transition-colors',
            mobileNav?.isOpen ? 'text-primary' : 'text-on-surface-variant hover:text-primary',
          ].join(' ')}
          aria-label="Abrir menu completo"
          aria-expanded={mobileNav?.isOpen}
          aria-controls="dashboard-mobile-nav-panel"
        >
          <Menu className="h-5 w-5 shrink-0" aria-hidden />
          Menu
        </button>
      </div>
    </nav>
  )
}
