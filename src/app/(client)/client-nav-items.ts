import type { LucideIcon } from 'lucide-react'
import { CalendarDays, Clock, Compass, Eye, User } from 'lucide-react'

export type ClientNavItem = {
  href: string
  label: string
  icon: LucideIcon
  comingSoon?: boolean
}

export const CLIENT_NAV_ITEMS: ClientNavItem[] = [
  { href: '/home', label: 'Início', icon: Eye },
  { href: '/home/explore', label: 'Explorar', icon: Compass, comingSoon: true },
  { href: '/home/appointments', label: 'Consultas', icon: CalendarDays },
  { href: '/home/history', label: 'Histórico', icon: Clock },
  { href: '/settings/perfil', label: 'Perfil', icon: User },
]

export const CLIENT_PAINEL_HREF = '/p/dashboard/home'

export function isClientNavItemActive(pathname: string, href: string): boolean {
  if (href === '/home') return pathname === '/home'
  if (href.startsWith('/settings')) return pathname === href || pathname.startsWith('/settings')
  return pathname === href || pathname.startsWith(`${href}/`)
}

export function isClientPainelActive(pathname: string): boolean {
  return pathname.startsWith('/p/dashboard') || pathname.startsWith('/b/dashboard')
}
