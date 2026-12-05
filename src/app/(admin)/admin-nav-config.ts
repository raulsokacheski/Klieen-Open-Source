import type { LucideIcon } from 'lucide-react'
import {
  LayoutDashboard,
  Users,
  CalendarDays,
  Puzzle,
  ShieldCheck,
  Shield,
  ScrollText,
  Bug,
  Activity,
  LifeBuoy,
  BookOpen,
  UserPlus,
  Layers,
  Megaphone,
  Sparkles,
  Smartphone,
  Bell,
} from 'lucide-react'
import type { AdminRole } from '@/lib/admin-auth'

export interface AdminNavItem {
  href: string
  label: string
  icon: LucideIcon
  role?: 'full_access'
  badgeKey?: 'growth'
}

export interface AdminNavGroup {
  id: string
  title: string
  description?: string
  role?: 'full_access'
  items: AdminNavItem[]
}

export const adminHomeItem: AdminNavItem = {
  href: '/admin/dashboard',
  label: 'Visão geral',
  icon: LayoutDashboard,
}

export const adminNavGroups: AdminNavGroup[] = [
  {
    id: 'gestao',
    title: 'Gestão da plataforma',
    description: 'Cadastros, contas e planos',
    items: [
      { href: '/admin/cadastros', label: 'Cadastros recentes', icon: UserPlus, badgeKey: 'growth' },
      { href: '/admin/contas', label: 'Contas', icon: Users },
      { href: '/admin/plans', label: 'Planos', icon: Layers },
      { href: '/admin/bookings', label: 'Reservas', icon: CalendarDays },
    ],
  },
  {
    id: 'atendimento',
    title: 'Suporte ao cliente',
    description: 'Chamados e central de ajuda',
    items: [
      { href: '/admin/tickets', label: 'Chamados', icon: LifeBuoy },
      { href: '/admin/help-articles', label: 'Artigos de ajuda', icon: BookOpen },
      { href: '/admin/changelog', label: 'Changelog', icon: Sparkles },
    ],
  },
  {
    id: 'observabilidade',
    title: 'Observabilidade',
    description: 'Monitoramento e diagnóstico',
    items: [
      { href: '/admin/monitoramento', label: 'Monitoramento', icon: Activity },
      { href: '/admin/cron-debug', label: 'Depuração de cron', icon: Bug, role: 'full_access' },
    ],
  },
  {
    id: 'marketing',
    title: 'Marketing',
    description: 'Campanhas e cupons',
    role: 'full_access',
    items: [{ href: '/admin/marketing', label: 'Campanhas e cupons', icon: Megaphone, role: 'full_access' }],
  },
  {
    id: 'governanca',
    title: 'Governança e segurança',
    description: 'Acesso, auditoria e integrações',
    role: 'full_access',
    items: [
      { href: '/admin/seguranca', label: 'Segurança', icon: Shield, role: 'full_access' },
      { href: '/admin/admins', label: 'Administradores', icon: ShieldCheck, role: 'full_access' },
      { href: '/admin/logs', label: 'Registros de auditoria', icon: ScrollText, role: 'full_access' },
      { href: '/admin/integracao', label: 'Integrações', icon: Puzzle, role: 'full_access' },
      { href: '/admin/app-mobile', label: 'App mobile', icon: Smartphone, role: 'full_access' },
      {
        href: '/admin/push-notifications',
        label: 'Push FCM',
        icon: Bell,
        role: 'full_access',
      },
    ],
  },
]

export function isAdminNavActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`)
}

export function filterAdminNavForRole(role: AdminRole) {
  const groups = adminNavGroups
    .filter((group) => !group.role || group.role === role)
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => !item.role || item.role === role),
    }))
    .filter((group) => group.items.length > 0)

  return groups
}

export function adminNavGroupIsActive(pathname: string, items: AdminNavItem[]): boolean {
  return items.some((item) => isAdminNavActive(pathname, item.href))
}
