'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import { Menu, ShieldCheck, X } from 'lucide-react'
import type { AdminRole } from '@/lib/admin-auth'
import { AdminBottomNav } from './AdminBottomNav'
import { AdminSidebarNav, AdminNavContent } from './AdminSidebarNav'
import { AdminThemeToggle } from './AdminThemeToggle'

type Props = {
  adminRole: AdminRole
  adminEmail: string
  growthBadgeCount?: number
  children: React.ReactNode
}

export function AdminAppChrome({ adminRole, adminEmail, growthBadgeCount = 0, children }: Props) {
  const [menuOpen, setMenuOpen] = useState(false)
  const pathname = usePathname()
  const closeRef = useRef<HTMLButtonElement>(null)

  const closeMenu = useCallback(() => setMenuOpen(false), [])

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      setMenuOpen(false)
    })
    return () => cancelAnimationFrame(id)
  }, [pathname])

  useEffect(() => {
    if (!menuOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeMenu()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [menuOpen, closeMenu])

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)')
    const onChange = () => {
      if (mq.matches) closeMenu()
    }
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [closeMenu])

  useEffect(() => {
    if (!menuOpen) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeRef.current?.focus()
    return () => {
      document.body.style.overflow = prev
    }
  }, [menuOpen])

  const roleLabel = adminRole === 'full_access' ? 'Super Admin' : 'Suporte'

  return (
    <div className="flex h-[100dvh] overflow-hidden bg-surface dark:bg-surface">
      <AdminSidebarNav
        adminRole={adminRole}
        adminEmail={adminEmail}
        growthBadgeCount={growthBadgeCount}
      />

      {/* Barra superior mobile + safe area */}
      <div className="fixed inset-x-0 top-0 z-50 flex flex-col border-b border-outline-variant/30 bg-surface-container-low pt-[env(safe-area-inset-top,0px)] md:hidden">
        <div className="flex h-14 shrink-0 items-center gap-2 px-3 sm:gap-3 sm:px-4">
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl text-on-surface hover:bg-surface-container-high"
            aria-label="Abrir menu de navegação"
            aria-expanded={menuOpen}
            aria-controls="admin-mobile-nav-panel"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg gradient-primary">
              <ShieldCheck className="h-4 w-4 text-on-primary" />
            </div>
            <span className="truncate text-sm font-bold text-on-surface">Painel admin</span>
          </div>
          <span className="max-w-[4.5rem] shrink-0 truncate text-[10px] font-bold uppercase tracking-wide text-outline sm:max-w-[6rem]">
            {roleLabel}
          </span>
          <AdminThemeToggle compact />
        </div>
      </div>

      {menuOpen && (
        <>
          <button
            type="button"
            className="fixed inset-0 z-[55] cursor-default bg-inverse-surface/50 backdrop-blur-[2px] md:hidden"
            onClick={closeMenu}
            aria-label="Fechar menu"
          />
          <div
            id="admin-mobile-nav-panel"
            role="dialog"
            aria-modal="true"
            aria-label="Menu administrativo"
            className="fixed inset-y-0 left-0 z-[60] flex w-[min(100%,20rem)] flex-col bg-surface-container-low shadow-xl dark:bg-surface-container-low md:hidden"
          >
            <div className="flex h-14 shrink-0 items-center justify-between border-b border-outline-variant/30 pl-4 pr-2 pt-[env(safe-area-inset-top,0px)]">
              <span className="text-sm font-bold text-on-surface">Menu</span>
              <button
                ref={closeRef}
                type="button"
                onClick={closeMenu}
                className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl text-on-surface-variant hover:bg-surface-container-high"
                aria-label="Fechar menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom,0px)]">
              <AdminNavContent
                adminRole={adminRole}
                adminEmail={adminEmail}
                growthBadgeCount={growthBadgeCount}
                onNavigate={closeMenu}
              />
            </div>
          </div>
        </>
      )}

      <main className="min-w-0 flex-1 overflow-y-auto overscroll-y-contain pt-[calc(3.5rem+env(safe-area-inset-top,0px))] pb-[calc(4.25rem+env(safe-area-inset-bottom,0px))] md:pb-0 md:pt-0">
        {children}
      </main>

      <AdminBottomNav onOpenFullMenu={() => setMenuOpen(true)} fullMenuOpen={menuOpen} />
    </div>
  )
}
