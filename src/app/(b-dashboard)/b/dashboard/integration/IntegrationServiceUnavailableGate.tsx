'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import { MessageCircleOff } from 'lucide-react'
import { checkManagedEvolutionAvailability } from '@/lib/actions/integrations'

const POLL_MS = 15_000
const MAIN_SCROLL_ID = 'dashboard-main-scroll'

type EvolutionServiceAvailabilityContextValue = {
  recheck: () => Promise<void>
}

const EvolutionServiceAvailabilityContext =
  createContext<EvolutionServiceAvailabilityContextValue | null>(null)

export function useEvolutionServiceAvailability() {
  return useContext(EvolutionServiceAvailabilityContext)
}

function getDashboardMainScrollRoot(): HTMLElement | null {
  return document.getElementById(MAIN_SCROLL_ID)
}

function IntegrationUnavailableNotice({ scrollRoot }: { scrollRoot: HTMLElement }) {
  return createPortal(
    <div
      className="absolute inset-0 z-30 flex items-center justify-center overscroll-none p-4 sm:p-8"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="integration-unavailable-title"
      aria-describedby="integration-unavailable-desc"
    >
      <div
        className="absolute inset-0 bg-primary/10 backdrop-blur-[3px]"
        aria-hidden
      />

      <div className="relative w-full max-w-[min(100%,22rem)] overflow-hidden rounded-3xl border border-primary/30 bg-surface-bright shadow-[0_16px_48px_rgba(0,80,97,0.18)] ring-1 ring-primary/10 dark:bg-surface-container-lowest dark:shadow-[0_16px_48px_rgba(0,0,0,0.45)]">
        <div className="h-1.5 bg-gradient-to-r from-primary via-primary-fixed-dim to-primary-fixed" />

        <div className="px-6 pb-5 pt-6 text-center">
          <span className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-fixed/70 text-primary ring-2 ring-primary/15 dark:bg-primary-container/50 dark:text-primary-fixed">
            <MessageCircleOff className="h-7 w-7" strokeWidth={1.75} aria-hidden />
          </span>

          <h2
            id="integration-unavailable-title"
            className="text-base font-extrabold tracking-tight text-on-surface sm:text-lg"
          >
            Serviço indisponível no momento
          </h2>
          <p
            id="integration-unavailable-desc"
            className="mt-2 text-sm leading-relaxed text-on-surface-variant"
          >
            Volte dentro de alguns instantes.
          </p>

          <div className="mt-5 flex items-center justify-center gap-2 text-[11px] font-medium text-primary/80 dark:text-primary-fixed-dim">
            <span
              className="inline-flex h-2 w-2 motion-safe:animate-pulse rounded-full bg-primary dark:bg-primary-fixed"
              aria-hidden
            />
            <span>Aguardando normalização do serviço</span>
          </div>
        </div>
      </div>
    </div>,
    scrollRoot,
  )
}

export function IntegrationServiceUnavailableGate({
  initialAvailable,
  children,
}: {
  initialAvailable: boolean
  children: ReactNode
}) {
  const router = useRouter()
  const [available, setAvailable] = useState(initialAvailable)
  const [scrollRoot, setScrollRoot] = useState<HTMLElement | null>(null)

  useEffect(() => {
    setAvailable(initialAvailable)
  }, [initialAvailable])

  useEffect(() => {
    setScrollRoot(getDashboardMainScrollRoot())
  }, [])

  const recheck = useCallback(async () => {
    const result = await checkManagedEvolutionAvailability()
    if (!('success' in result) || !result.success) return

    setAvailable((prev) => {
      if (!prev && result.available) {
        router.refresh()
      }
      return result.available
    })
  }, [router])

  useEffect(() => {
    void recheck()
    const id = window.setInterval(() => {
      void recheck()
    }, POLL_MS)

    return () => {
      window.clearInterval(id)
    }
  }, [recheck])

  useEffect(() => {
    if (available) return

    const root = getDashboardMainScrollRoot()
    if (!root) return

    const prevOverflow = root.style.overflow
    root.style.overflow = 'hidden'

    return () => {
      root.style.overflow = prevOverflow
    }
  }, [available])

  return (
    <EvolutionServiceAvailabilityContext.Provider value={{ recheck }}>
      <div className="relative min-w-0">
        <div
          className={[
            'flex min-w-0 flex-col gap-6 transition-[opacity,filter] duration-300 sm:gap-8',
            available ? '' : 'pointer-events-none select-none opacity-40 saturate-50',
          ].join(' ')}
          aria-hidden={!available}
        >
          {children}
        </div>
        {!available && scrollRoot ? (
          <IntegrationUnavailableNotice scrollRoot={scrollRoot} />
        ) : null}
      </div>
    </EvolutionServiceAvailabilityContext.Provider>
  )
}
