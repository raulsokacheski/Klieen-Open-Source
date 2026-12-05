'use client'

import Link from 'next/link'
import { signOut } from '@/lib/actions/auth'
import { getMarketingCommunityAnchorProps } from '@/lib/marketing-links'
import { LayoutDashboard, LogOut, ChevronDown, Home } from 'lucide-react'
import { useState, useRef, useEffect, useTransition } from 'react'
import { ActionConfirmDialog } from '@/components/dashboard/ActionConfirmDialog'

interface NavActionsProps {
  user: { email: string; name: string } | null
}

export function NavActions({ user }: NavActionsProps) {
  const [open, setOpen] = useState(false)
  const [confirmLogout, setConfirmLogout] = useState(false)
  const [isSigningOut, startSignOutTransition] = useTransition()
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [])

  function handleConfirmLogout() {
    startSignOutTransition(async () => {
      await signOut()
    })
  }

  if (!user) {
    return (
      <a
        {...getMarketingCommunityAnchorProps()}
        className="text-sm font-medium gradient-primary text-on-primary px-4 py-2 rounded-xl transition-colors cursor-pointer"
      >
        Entrar no grupo
      </a>
    )
  }

  const initials = user.name
    .split(' ')
    .slice(0, 2)
    .map((n) => n[0])
    .join('')
    .toUpperCase()

  return (
    <>
      <div className="relative" ref={ref}>
        <button
          onClick={() => setOpen((v) => !v)}
          className="flex items-center gap-2 bg-surface-container-high hover:bg-surface-container-highest transition-colors rounded-xl px-3 py-2 cursor-pointer"
        >
          <span className="w-7 h-7 rounded-full gradient-primary text-on-primary text-xs font-bold flex items-center justify-center">
            {initials}
          </span>
          <span className="text-sm font-medium text-on-surface max-w-[120px] truncate hidden sm:block">
            {user.name}
          </span>
          <ChevronDown className={`w-4 h-4 text-outline transition-transform ${open ? 'rotate-180' : ''}`} />
        </button>

        {open && (
          <div className="absolute right-0 mt-2 w-52 bg-surface-container-lowest rounded-2xl shadow-ambient py-1 z-50">
            <div className="px-4 py-2.5">
              <p className="text-xs font-medium text-on-surface truncate">{user.name}</p>
              <p className="text-xs text-on-surface-variant truncate">{user.email}</p>
            </div>
            <Link
              href="/home"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 px-4 py-2.5 text-sm text-on-surface-variant hover:bg-surface-container-high hover:text-primary transition-colors"
            >
              <Home className="w-4 h-4" />
              Minha área
            </Link>
            <Link
              href="/p/dashboard/home"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 px-4 py-2.5 text-sm text-on-surface-variant hover:bg-surface-container-high hover:text-primary transition-colors"
            >
              <LayoutDashboard className="w-4 h-4" />
              Painel profissional
            </Link>
            <button
              type="button"
              onClick={() => {
                setOpen(false)
                setConfirmLogout(true)
              }}
              className="flex items-center gap-2 w-full px-4 py-2.5 text-sm text-on-surface-variant hover:bg-error-container/20 hover:text-error transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Sair
            </button>
          </div>
        )}
      </div>

      <ActionConfirmDialog
        open={confirmLogout}
        title="Sair da conta?"
        description="Você precisará entrar novamente para acessar o painel."
        confirmLabel="Sim, sair"
        cancelLabel="Cancelar"
        isPending={isSigningOut}
        titleId="nav-logout-confirm-title"
        centered
        onConfirm={handleConfirmLogout}
        onCancel={() => !isSigningOut && setConfirmLogout(false)}
      />
    </>
  )
}
