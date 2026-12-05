'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Settings2, Bell, UserCog, CreditCard, Receipt, ShieldAlert, Shield, User } from 'lucide-react'

export const SETTINGS_NAV_CATEGORIES = [
  { href: '/settings/geral',        label: 'Geral',               icon: Settings2,   desc: 'Preferências gerais',    danger: false },
  { href: '/settings/perfil',       label: 'Perfil',              icon: User,         desc: 'Dados pessoais',         danger: false },
  { href: '/settings/notificacoes', label: 'Notificações',        icon: Bell,         desc: 'E-mails e alertas',      danger: false },
  { href: '/settings/conta',        label: 'Conta',               icon: UserCog,      desc: 'E-mail e senha',         danger: false },
  { href: '/settings/privacidade',  label: 'Privacidade',         icon: Shield,       desc: 'Dados compartilhados',   danger: false },
  { href: '/settings/plano',        label: 'Plano & Faturamento', icon: CreditCard,   desc: 'Assinatura, pagamentos e planos', danger: false },
  { href: '/settings/plano/historico', label: 'Histórico de cobranças', icon: Receipt, desc: 'Todas as faturas e pagamentos', danger: false },
  { href: '/settings/zona-perigo',  label: 'Zona Perigosa',       icon: ShieldAlert,  desc: 'Excluir dados e conta',  danger: true  },
] as const

function isNavActive(pathname: string, href: string): boolean {
  if (pathname === href) return true
  // Sub-rota de plano (ex.: histórico) não deve marcar "Plano & Faturamento" como ativo.
  if (href === '/settings/plano') return false
  return pathname.startsWith(`${href}/`)
}

function linkClasses(active: boolean, danger: boolean) {
  if (active) {
    return danger
      ? 'bg-error-container/30 text-error'
      : 'bg-surface-container-lowest text-primary shadow-ambient'
  }
  return danger
    ? 'text-error hover:bg-error-container/20'
    : 'text-on-surface-variant hover:bg-surface-container-high hover:text-primary'
}

function iconWrapClasses(active: boolean, danger: boolean) {
  if (active) {
    return danger
      ? 'bg-error-container/40 text-error'
      : 'bg-primary-fixed/20 text-primary'
  }
  return danger
    ? 'bg-error-container/10 text-error/60 group-hover:bg-error-container/20'
    : 'bg-surface-container-high text-on-surface-variant group-hover:bg-primary-fixed/20 group-hover:text-primary'
}

export function SettingsSidebarNav() {
  const pathname = usePathname()

  return (
    <nav className="flex flex-col gap-1" aria-label="Seções de configurações">
      {SETTINGS_NAV_CATEGORIES.map(({ href, label, icon: Icon, desc, danger }) => {
        const active = isNavActive(pathname, href)
        return (
          <Link
            key={href}
            href={href}
            className={[
              'group flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all',
              linkClasses(active, danger),
            ].join(' ')}
            aria-current={active ? 'page' : undefined}
          >
            <span
              className={[
                'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors',
                iconWrapClasses(active, danger),
              ].join(' ')}
            >
              <Icon className="h-4 w-4" aria-hidden />
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="truncate leading-tight">{label}</span>
              <span
                className={[
                  'truncate text-[10px] font-normal leading-tight',
                  active
                    ? danger
                      ? 'text-error/60'
                      : 'text-primary/60'
                    : 'text-outline',
                ].join(' ')}
              >
                {desc}
              </span>
            </span>
          </Link>
        )
      })}
    </nav>
  )
}
