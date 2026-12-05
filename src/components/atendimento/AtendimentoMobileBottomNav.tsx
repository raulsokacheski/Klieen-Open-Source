'use client'

import type { ReactNode } from 'react'

export type AtendimentoBottomNavItem = {
  id: string
  label: string
  shortLabel?: string
  icon: ReactNode
  active?: boolean
  disabled?: boolean
  /** Dot: draft amber / ready secondary */
  status?: 'empty' | 'draft' | 'ready' | 'locked'
  onClick: () => void
}

type AtendimentoMobileBottomNavProps = {
  items: AtendimentoBottomNavItem[]
  /** Espaço para o safe-area; o Shell já aplica padding no main. */
  className?: string
}

/**
 * Navbar inferior do atendimento (mobile) — troca rápida entre ficha, receita, arquivos, etc.
 */
export function AtendimentoMobileBottomNav({
  items,
  className = '',
}: AtendimentoMobileBottomNavProps) {
  if (!items.length) return null

  return (
    <nav
      aria-label="Documentos do atendimento"
      className={`fixed inset-x-0 bottom-0 z-40 border-t border-outline-variant/40 bg-surface-container-lowest/95 backdrop-blur-md md:hidden ${className}`}
    >
      <ul
        className="mx-auto flex max-w-[1360px] items-stretch gap-0.5 overflow-x-auto overscroll-x-contain px-1.5 pt-1.5 [-ms-overflow-style:none] [scrollbar-width:none] pb-[max(0.4rem,env(safe-area-inset-bottom))] [&::-webkit-scrollbar]:hidden"
      >
        {items.map((item) => {
          const active = Boolean(item.active)
          return (
            <li key={item.id} className="min-w-0 flex-1 basis-0">
              <button
                type="button"
                onClick={item.onClick}
                disabled={item.disabled}
                aria-current={active ? 'page' : undefined}
                className={`relative flex h-[3.5rem] w-full min-w-[3.35rem] cursor-pointer flex-col items-center justify-center gap-0.5 rounded-xl px-1 transition-colors active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-45 disabled:active:scale-100 ${
                  active
                    ? 'bg-primary/10 text-primary'
                    : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
                }`}
              >
                <span className="relative flex h-5 w-5 items-center justify-center [&>svg]:h-5 [&>svg]:w-5" aria-hidden>
                  {item.icon}
                  {item.status === 'draft' ? (
                    <span className="absolute -right-1 -top-0.5 h-1.5 w-1.5 rounded-full bg-amber-500" />
                  ) : item.status === 'ready' || item.status === 'locked' ? (
                    <span className="absolute -right-1 -top-0.5 h-1.5 w-1.5 rounded-full bg-secondary" />
                  ) : null}
                </span>
                <span
                  className={`max-w-full truncate text-[10px] font-semibold leading-none ${
                    active ? 'text-primary' : ''
                  }`}
                >
                  {item.shortLabel ?? item.label}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
