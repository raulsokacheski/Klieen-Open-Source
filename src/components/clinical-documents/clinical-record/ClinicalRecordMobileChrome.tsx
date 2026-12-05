'use client'

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { LayoutList, Menu, SquareStack, X, type LucideIcon } from 'lucide-react'

export type ClinicalRecordMobileNavItem = {
  id: string
  label: string
  icon: LucideIcon
  enabled: boolean
  tone?: 'default' | 'objective' | 'subjective'
}

type ClinicalRecordMobileChromeProps = {
  items: ClinicalRecordMobileNavItem[]
  viewMode: 'focus' | 'full'
  activeSection: string
  onViewModeChange: (mode: 'focus' | 'full') => void
  onSelectSection: (id: string) => void
}

/**
 * Mobile: barra superior com seção atual + drawer.
 * Voltar/Avançar ficam no final de cada módulo (`MobileModulePager`).
 */
export function ClinicalRecordMobileChrome({
  items,
  viewMode,
  activeSection,
  onViewModeChange,
  onSelectSection,
}: ClinicalRecordMobileChromeProps) {
  const [open, setOpen] = useState(false)
  const [mounted, setMounted] = useState(false)
  const closeRef = useRef<HTMLButtonElement>(null)
  const titleId = useId()

  const activeIndex = useMemo(() => {
    const idx = items.findIndex((item) => item.id === activeSection)
    return idx >= 0 ? idx : 0
  }, [items, activeSection])

  const active = items[activeIndex] ?? items[0]
  const ActiveIcon = active?.icon
  const positionLabel =
    items.length > 0 ? `${activeIndex + 1}/${items.length}` : '—'

  useEffect(() => setMounted(true), [])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)')
    const onChange = () => {
      if (mq.matches) setOpen(false)
    }
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  useEffect(() => {
    if (!open) {
      document.body.style.overflow = ''
      return
    }
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeRef.current?.focus()
    return () => {
      document.body.style.overflow = prev
    }
  }, [open])

  const selectSection = (id: string) => {
    onSelectSection(id)
    setOpen(false)
  }

  const drawer =
    mounted && open
      ? createPortal(
          <div className="lg:hidden">
            <button
              type="button"
              className="fixed inset-0 z-[80] cursor-default bg-inverse-surface/50 backdrop-blur-[2px]"
              aria-label="Fechar menu de seções"
              onClick={() => setOpen(false)}
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              className="fixed inset-y-0 left-0 z-[90] flex w-[min(100vw,18.5rem)] max-w-full flex-col bg-surface-container-lowest shadow-xl pt-[env(safe-area-inset-top,0px)]"
            >
              <div className="flex h-14 shrink-0 items-center justify-between border-b border-outline-variant/30 px-3">
                <div className="min-w-0">
                  <p id={titleId} className="text-sm font-bold text-on-surface">
                    Seções da ficha
                  </p>
                  <p className="truncate text-[11px] text-on-surface-variant">
                    {viewMode === 'focus' ? 'Modo módulo' : 'Ficha completa'}
                    {' · '}
                    {positionLabel}
                  </p>
                </div>
                <button
                  ref={closeRef}
                  type="button"
                  onClick={() => setOpen(false)}
                  className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl text-on-surface-variant hover:bg-surface-container-high"
                  aria-label="Fechar"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="shrink-0 border-b border-outline-variant/25 px-3 py-3">
                <div className="grid grid-cols-2 gap-1 rounded-xl border border-outline-variant/40 bg-surface-container-low p-1">
                  <ModeButton
                    active={viewMode === 'focus'}
                    onClick={() => onViewModeChange('focus')}
                    icon={<SquareStack className="h-3.5 w-3.5" aria-hidden />}
                    label="Módulo"
                  />
                  <ModeButton
                    active={viewMode === 'full'}
                    onClick={() => onViewModeChange('full')}
                    icon={<LayoutList className="h-3.5 w-3.5" aria-hidden />}
                    label="Completa"
                  />
                </div>
              </div>

              <ul className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain px-2 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
                {items.map((item, index) => {
                  const Icon = item.icon
                  const isActive = activeSection === item.id
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => selectSection(item.id)}
                        className={`flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition-colors ${
                          isActive
                            ? item.tone === 'objective'
                              ? 'bg-slate-700 text-white shadow-sm dark:bg-slate-500 dark:text-slate-950'
                              : 'bg-primary text-on-primary shadow-sm shadow-primary/20'
                            : item.tone === 'objective'
                              ? 'text-slate-700 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800/60'
                              : item.tone === 'subjective'
                                ? 'text-primary hover:bg-primary/10'
                                : item.enabled
                                  ? 'text-on-surface hover:bg-surface-container'
                                  : 'text-on-surface-variant/70 hover:bg-surface-container-low'
                        }`}
                      >
                        <span
                          className={`w-5 shrink-0 text-center text-[10px] font-bold tabular-nums ${
                            isActive ? 'opacity-80' : 'opacity-50'
                          }`}
                        >
                          {index + 1}
                        </span>
                        <Icon className="h-4 w-4 shrink-0 opacity-90" aria-hidden />
                        <span className="min-w-0 flex-1 truncate">{item.label}</span>
                        {!item.enabled ? (
                          <span className="text-[10px] font-bold uppercase tracking-wide opacity-70">
                            off
                          </span>
                        ) : null}
                      </button>
                    </li>
                  )
                })}
              </ul>
            </div>
          </div>,
          document.body,
        )
      : null

  return (
    <div className="sticky top-0 z-20 -mx-1 mb-3 border-b border-outline-variant/30 bg-surface/95 px-1 pb-2.5 pt-1 backdrop-blur-md supports-[backdrop-filter]:bg-surface/90 lg:hidden">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-outline-variant/40 bg-surface-container-lowest px-2.5 text-sm font-semibold text-on-surface shadow-sm transition-colors hover:bg-surface-container active:scale-[0.98]"
          aria-expanded={open}
          aria-haspopup="dialog"
          aria-label="Abrir menu de seções"
        >
          <Menu className="h-4 w-4 text-primary" aria-hidden />
          <span className="hidden sm:inline" aria-hidden>
            Menu
          </span>
        </button>

        <div
          className={`min-w-0 flex-1 rounded-xl px-3 py-1.5 ${
            active?.tone === 'objective'
              ? 'bg-slate-100 dark:bg-slate-800/50'
              : active?.tone === 'subjective'
                ? 'bg-primary/10'
                : 'bg-surface-container-low'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-on-surface-variant">
              {viewMode === 'full' ? 'Seção atual' : 'Seção'}
            </p>
            <p className="shrink-0 text-[10px] font-bold tabular-nums text-primary/80">
              {positionLabel}
            </p>
          </div>
          <p className="flex min-w-0 items-center gap-1.5 text-sm font-bold text-on-surface">
            {ActiveIcon ? (
              <ActiveIcon
                className={`h-3.5 w-3.5 shrink-0 ${
                  active?.tone === 'objective'
                    ? 'text-slate-700 dark:text-slate-300'
                    : 'text-primary'
                }`}
                aria-hidden
              />
            ) : null}
            <span className="truncate">{active?.label ?? '—'}</span>
          </p>
        </div>

        <button
          type="button"
          onClick={() => onViewModeChange(viewMode === 'focus' ? 'full' : 'focus')}
          className="inline-flex h-11 shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-outline-variant/40 bg-surface-container-lowest px-2.5 text-xs font-semibold text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface"
          title={viewMode === 'focus' ? 'Mudar para ficha completa' : 'Mudar para modo módulo'}
          aria-label={viewMode === 'focus' ? 'Modo módulo ativo' : 'Ficha completa ativa'}
        >
          {viewMode === 'focus' ? (
            <SquareStack className="h-3.5 w-3.5" aria-hidden />
          ) : (
            <LayoutList className="h-3.5 w-3.5" aria-hidden />
          )}
        </button>
      </div>

      {drawer}
    </div>
  )
}

function ModeButton({
  active,
  onClick,
  icon,
  label,
}: {
  active: boolean
  onClick: () => void
  icon: ReactNode
  label: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`inline-flex min-h-10 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-semibold transition-colors ${
        active
          ? 'bg-primary text-on-primary shadow-sm'
          : 'text-on-surface-variant hover:bg-surface-container-lowest hover:text-on-surface'
      }`}
    >
      {icon}
      {label}
    </button>
  )
}
