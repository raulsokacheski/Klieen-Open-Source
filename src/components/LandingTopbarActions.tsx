'use client'

import Link from 'next/link'
import { Moon, Sun } from 'lucide-react'
import { useTheme } from '@/components/ThemeProvider'
import { AccountSelector } from '@/components/AccountSelector'
import type { BusinessOption } from '@/components/AccountSelector'

interface Props {
  user: { email: string; name: string } | null
  businesses?: BusinessOption[]
  currentBusinessId?: string
  showAdminPanel?: boolean
}

export function LandingTopbarActions({ user, businesses = [], currentBusinessId, showAdminPanel = false }: Props) {
  const { theme, toggleTheme } = useTheme()

  return (
    <div className="flex items-center gap-2">
      <button
        onClick={toggleTheme}
        aria-label="Alternar tema"
        className="cursor-pointer flex h-9 w-9 items-center justify-center rounded-xl border border-outline-variant/40 bg-surface-container text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface"
      >
        {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
      </button>

      {user ? (
        <AccountSelector
          userName={user.name}
          userEmail={user.email}
          businesses={businesses}
          currentBusinessId={currentBusinessId}
          showAdminPanel={showAdminPanel}
        />
      ) : (
        <>
          <Link
            href="/login"
            className="hidden cursor-pointer rounded-xl border border-outline-variant/40 bg-surface-container px-4 py-2 text-sm font-medium text-on-surface transition-colors hover:bg-surface-container-high sm:inline-flex"
          >
            Fazer login
          </Link>
          <Link
            href="/register"
            className="hidden cursor-pointer rounded-xl px-4 py-2 text-sm font-medium text-on-primary gradient-primary transition-colors hover:brightness-105 sm:inline-flex"
          >
            Criar conta grátis
          </Link>
        </>
      )}
    </div>
  )
}
