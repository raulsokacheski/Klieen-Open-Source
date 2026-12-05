'use client'

import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { createPortal } from 'react-dom'
import Link from 'next/link'
import { Menu, X } from 'lucide-react'

type NavItem = { key: string; label: string; href: string }

type Props = {
  slug: string
  visibleItems: NavItem[]
  menuTitle: string
  ctaLabel: string
  headerCtaAnimation: string
  /** Mesmas vars que em `.lp-root` — portal em `document.body` não herda tokens da landing. */
  landingPortalHeaderVars: CSSProperties
}

export function LandingHeaderMobileMenu({
  slug,
  visibleItems,
  menuTitle,
  ctaLabel,
  headerCtaAnimation,
  landingPortalHeaderVars,
}: Props) {
  const [open, setOpen] = useState(false)
  const closeRef = useRef<HTMLButtonElement>(null)
  const menuTitleText = menuTitle.trim()
  const ctaText = ctaLabel.trim()

  useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeRef.current?.focus()
    return () => {
      document.body.style.overflow = prev
    }
  }, [open])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open])

  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)')
    const onChange = () => {
      if (mq.matches) setOpen(false)
    }
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  if (visibleItems.length === 0) return null

  return (
    <div className="md:hidden">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-full transition-colors hover:bg-[color-mix(in_srgb,var(--lp-header-text)_10%,transparent)]"
        style={{ color: 'var(--lp-header-text)' }}
        aria-expanded={open}
        aria-controls="lp-public-header-mobile-panel"
        aria-label="Abrir menu de seções"
      >
        <Menu className="h-6 w-6" />
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div className="fixed inset-0 z-[100]" style={landingPortalHeaderVars}>
            <button
              type="button"
              className="absolute inset-0 z-0 cursor-default bg-black/55 backdrop-blur-[2px]"
              onClick={() => setOpen(false)}
              aria-label="Fechar menu"
            />
            <div
              id="lp-public-header-mobile-panel"
              role="dialog"
              aria-modal="true"
              aria-label="Navegação"
              className="absolute inset-y-0 left-0 z-10 flex w-[min(100%,20rem)] flex-col shadow-xl"
              style={{
                background: 'var(--lp-header-bg)',
                borderRight:
                  '1px solid color-mix(in srgb, var(--lp-header-text) 12%, transparent)',
              }}
            >
              <div
                className="flex h-14 shrink-0 items-center justify-between border-b px-3"
                style={{
                  borderColor:
                    'color-mix(in srgb, var(--lp-header-text) 12%, transparent)',
                }}
              >
                <span
                  className="text-sm font-bold"
                  style={{ color: 'var(--lp-header-text)' }}
                >
                  {menuTitleText}
                </span>
                <button
                  ref={closeRef}
                  type="button"
                  onClick={() => setOpen(false)}
                  className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl transition-colors hover:bg-[color-mix(in_srgb,var(--lp-header-text)_10%,transparent)]"
                  style={{ color: 'var(--lp-header-text)' }}
                  aria-label="Fechar menu"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <nav className="min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain p-3">
                {visibleItems.map((item) => (
                  <a
                    key={item.key}
                    href={item.href}
                    onClick={() => setOpen(false)}
                    className="block cursor-pointer rounded-xl px-3 py-3 text-sm font-semibold transition-colors hover:bg-[color-mix(in_srgb,var(--lp-header-text)_10%,transparent)]"
                    style={{ color: 'var(--lp-header-text)' }}
                  >
                    {item.label}
                  </a>
                ))}
                {ctaText ? (
                  <Link
                    href={`/${slug}/schedule`}
                    onClick={() => setOpen(false)}
                    className={[
                      'lp-btn lp-btn-header-cta mt-4 flex w-full cursor-pointer items-center justify-center',
                      headerCtaAnimation,
                    ]
                      .filter(Boolean)
                      .join(' ')}
                  >
                    {ctaText}
                  </Link>
                ) : null}
              </nav>
            </div>
          </div>,
          document.body,
        )}
    </div>
  )
}
