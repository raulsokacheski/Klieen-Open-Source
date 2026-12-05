'use client'

import { Suspense, useEffect, useRef } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'
import { X } from 'lucide-react'
import { useMobileNavOptional } from '@/components/dashboard/MobileNavContext'

/** Fecha o drawer ao mudar rota ou query (?nova=1, ?unidade=…). */
function CloseMobileNavOnRouteChange() {
  const nav = useMobileNavOptional()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const queryKey = searchParams.toString()

  useEffect(() => {
    nav?.close()
    // eslint-disable-next-line react-hooks/exhaustive-deps -- pathname/query apenas; `nav` muda a cada toggle
  }, [pathname, queryKey])

  return null
}

type Props = {
  children: React.ReactNode
  title?: string
  /** Drawer só abaixo deste breakpoint (alinhado à sidebar da área). */
  hideFrom?: 'md' | 'lg'
  /** Classes extras no painel (ex.: fundo branco na sidebar B). */
  panelClassName?: string
}

export function MobileSidebarDrawer({
  children,
  title = 'Menu',
  hideFrom = 'md',
  panelClassName = 'bg-surface-container-low dark:bg-surface-container-low',
}: Props) {
  const nav = useMobileNavOptional()
  const closeRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!nav?.isOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') nav.close()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [nav])

  useEffect(() => {
    const mq = window.matchMedia(hideFrom === 'lg' ? '(min-width: 1024px)' : '(min-width: 768px)')
    const onChange = () => {
      if (mq.matches) nav?.close()
    }
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [nav, hideFrom])

  useEffect(() => {
    if (!nav?.isOpen) {
      document.body.style.overflow = ''
      return
    }
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeRef.current?.focus()
    return () => {
      document.body.style.overflow = prev
    }
  }, [nav?.isOpen])

  if (!nav) return null

  const { isOpen, close } = nav

  return (
    <div className={hideFrom === 'lg' ? 'lg:hidden' : 'md:hidden'}>
      <Suspense fallback={null}>
        <CloseMobileNavOnRouteChange />
      </Suspense>
      {isOpen && (
        <>
          <button
            type="button"
            className="fixed inset-0 z-[65] bg-inverse-surface/50 backdrop-blur-[2px] cursor-default"
            onClick={close}
            aria-label="Fechar menu"
          />
          <div
            id="dashboard-mobile-nav-panel"
            role="dialog"
            aria-modal="true"
            aria-label={title}
            className={`fixed inset-y-0 left-0 z-[70] flex w-[min(100vw,20rem)] max-w-full flex-col shadow-xl pt-[env(safe-area-inset-top,0px)] ${panelClassName}`}
          >
            <div className="flex h-14 shrink-0 items-center justify-between border-b border-outline-variant/30 px-3">
              <span className="text-sm font-bold text-on-surface">{title}</span>
              <button
                ref={closeRef}
                type="button"
                onClick={close}
                className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl text-on-surface-variant hover:bg-surface-container-high"
                aria-label="Fechar menu"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain pb-[env(safe-area-inset-bottom,0px)]">
              {children}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
