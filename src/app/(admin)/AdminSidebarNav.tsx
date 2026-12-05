'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'
import { ChevronDown, ChevronRight, LogOut, ShieldCheck } from 'lucide-react'
import type { AdminRole } from '@/lib/admin-auth'
import {
  adminHomeItem,
  adminNavGroupIsActive,
  filterAdminNavForRole,
  isAdminNavActive,
  type AdminNavItem,
} from './admin-nav-config'
import { AdminThemeToggle } from './AdminThemeToggle'

export type AdminNavContentProps = {
  adminRole: AdminRole
  adminEmail: string
  growthBadgeCount?: number
  /** Fecha o drawer mobile ao navegar */
  onNavigate?: () => void
}

function NavLink({
  item,
  pathname,
  growthBadgeCount,
  onNavigate,
  nested = false,
}: {
  item: AdminNavItem
  pathname: string
  growthBadgeCount: number
  onNavigate?: () => void
  nested?: boolean
}) {
  const active = isAdminNavActive(pathname, item.href)
  const Icon = item.icon
  const badge =
    item.badgeKey === 'growth' && growthBadgeCount > 0 ? growthBadgeCount : null

  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      className={[
        'flex cursor-pointer items-center gap-3 rounded-xl text-sm font-medium transition-all',
        nested ? 'px-3 py-2.5' : 'px-4 py-3',
        active
          ? 'bg-surface-container-lowest text-primary shadow-ambient'
          : 'text-on-surface-variant hover:translate-x-0.5 hover:bg-surface-container-highest/50 hover:text-primary md:hover:translate-x-1',
      ].join(' ')}
    >
      <Icon className="h-4 w-4 shrink-0" />
      <span className="min-w-0 flex-1 leading-tight">{item.label}</span>
      {badge !== null ? (
        <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-[10px] font-bold tabular-nums text-on-secondary">
          {badge > 99 ? '99+' : badge}
        </span>
      ) : null}
      {active && !nested ? <ChevronRight className="h-3.5 w-3.5 shrink-0 opacity-50" /> : null}
    </Link>
  )
}

export function AdminNavContent({ adminRole, adminEmail, growthBadgeCount = 0, onNavigate }: AdminNavContentProps) {
  const pathname = usePathname()
  const visibleGroups = useMemo(() => filterAdminNavForRole(adminRole), [adminRole])

  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>(() => {
    const initial: Record<string, boolean> = {}
    for (const group of visibleGroups) {
      if (adminNavGroupIsActive(pathname, group.items)) {
        initial[group.id] = true
      }
    }
    return initial
  })

  useEffect(() => {
    for (const group of visibleGroups) {
      if (adminNavGroupIsActive(pathname, group.items)) {
        setOpenGroups((prev) => (prev[group.id] ? prev : { ...prev, [group.id]: true }))
      }
    }
  }, [pathname, visibleGroups])

  const roleBadge =
    adminRole === 'full_access' ? (
      <span className="rounded-full bg-primary/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-primary">
        Super Admin
      </span>
    ) : (
      <span className="rounded-full bg-secondary/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest text-secondary">
        Suporte
      </span>
    )

  const homeActive = isAdminNavActive(pathname, adminHomeItem.href)

  return (
    <>
      <nav className="space-y-4 p-3">
        <div>
          <p className="px-3 pb-1.5 text-[10px] font-extrabold uppercase tracking-widest text-outline">
            Início
          </p>
          <NavLink
            item={adminHomeItem}
            pathname={pathname}
            growthBadgeCount={growthBadgeCount}
            onNavigate={onNavigate}
          />
        </div>

        {visibleGroups.map((group) => {
          const groupActive = adminNavGroupIsActive(pathname, group.items)
          const isOpen = openGroups[group.id] ?? false

          return (
            <div key={group.id}>
              <button
                type="button"
                onClick={() => setOpenGroups((prev) => ({ ...prev, [group.id]: !isOpen }))}
                className={[
                  'flex w-full cursor-pointer items-start gap-2 rounded-xl px-3 py-2.5 text-left transition-colors',
                  groupActive
                    ? 'bg-surface-container-highest/40 text-on-surface'
                    : 'text-on-surface-variant hover:bg-surface-container-highest/30 hover:text-on-surface',
                ].join(' ')}
                aria-expanded={isOpen}
              >
                <div className="min-w-0 flex-1">
                  <p className="text-[10px] font-extrabold uppercase tracking-widest text-outline">
                    {group.title}
                  </p>
                  {group.description ? (
                    <p className="mt-0.5 text-[11px] leading-snug text-outline/90">{group.description}</p>
                  ) : null}
                </div>
                <ChevronDown
                  className={[
                    'mt-0.5 h-4 w-4 shrink-0 text-outline transition-transform duration-200',
                    isOpen ? 'rotate-180' : '',
                  ].join(' ')}
                  aria-hidden
                />
              </button>

              {isOpen ? (
                <div className="ml-2 mt-1 space-y-0.5 border-l border-outline-variant/40 pl-2">
                  {group.items.map((item) => (
                    <NavLink
                      key={item.href}
                      item={item}
                      pathname={pathname}
                      growthBadgeCount={growthBadgeCount}
                      onNavigate={onNavigate}
                      nested
                    />
                  ))}
                </div>
              ) : null}
            </div>
          )
        })}
      </nav>

      <div className="space-y-3 border-t border-outline-variant/30 p-4 pb-[max(1rem,env(safe-area-inset-bottom,0px))]">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10">
            <ShieldCheck className="h-3.5 w-3.5 text-primary" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-medium text-on-surface">{adminEmail}</p>
            <div className="mt-0.5">{roleBadge}</div>
          </div>
        </div>
        <Link
          href="/p/dashboard/home"
          onClick={onNavigate}
          className="flex w-full cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium text-on-surface-variant transition-colors hover:bg-surface-container-highest/50 hover:text-primary"
        >
          <LogOut className="h-3.5 w-3.5 shrink-0" />
          Voltar ao painel
        </Link>
        <div className="flex items-center justify-between px-1">
          <span className="text-[11px] font-medium text-outline">Aparência</span>
          <AdminThemeToggle />
        </div>
      </div>
    </>
  )
}

interface SidebarProps {
  adminRole: AdminRole
  adminEmail: string
  growthBadgeCount?: number
}

export function AdminSidebarNav({ adminRole, adminEmail, growthBadgeCount = 0 }: SidebarProps) {
  const panelSubtitle = adminRole === 'full_access' ? 'Super Admin · KLIEEN' : 'Suporte · KLIEEN'

  return (
    <aside className="hidden h-screen w-64 shrink-0 flex-col border-r border-outline-variant/30 bg-surface-container-low dark:bg-surface-container-low md:flex">
      <div className="flex h-16 shrink-0 items-center gap-3 border-b border-outline-variant/30 px-4">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl gradient-primary">
          <ShieldCheck className="h-4 w-4 text-on-primary" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-bold leading-none text-on-surface">Painel Admin</p>
          <p className="mt-0.5 truncate text-[11px] text-outline">{panelSubtitle}</p>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
        <AdminNavContent
          adminRole={adminRole}
          adminEmail={adminEmail}
          growthBadgeCount={growthBadgeCount}
        />
      </div>
    </aside>
  )
}
