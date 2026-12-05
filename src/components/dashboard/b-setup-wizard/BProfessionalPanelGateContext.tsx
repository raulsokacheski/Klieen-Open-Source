'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { usePathname } from 'next/navigation'
import Link from 'next/link'
import { ArrowRight, CheckCircle2, Circle, X } from 'lucide-react'
import { INITIAL_SETUP_STEPS } from '@/lib/initial-setup/steps'
import { SetupStepTierBadge } from '@/components/dashboard/initial-setup/SetupStepTierBadge'
import { useBSetupWizardOptional } from './BSetupWizardProvider'

const SETUP_HREF = '/b/dashboard/configuracao-inicial'

type BProfessionalPanelGateContextValue = {
  isBlocked: boolean
  openGate: () => void
  /** Retorna false se a navegação foi bloqueada (modal aberto). */
  tryNavigate: (href: string, navigate: (href: string) => void) => boolean
}

const Ctx = createContext<BProfessionalPanelGateContextValue | null>(null)

export function useBProfessionalPanelGateOptional() {
  return useContext(Ctx)
}

function isProfessionalPanelHref(href: string) {
  return href.startsWith('/p/dashboard')
}

function BProfessionalPanelGateModal({
  open,
  onClose,
}: {
  open: boolean
  onClose: () => void
}) {
  const wizard = useBSetupWizardOptional()
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open || !wizard || !mounted) return null

  const essentialSteps = INITIAL_SETUP_STEPS.filter((s) => s.essential).map((step) => ({
    label: step.label,
    done: step.isComplete(wizard.counts),
  }))
  const pendingCount = essentialSteps.filter((s) => !s.done).length

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center p-0 sm:items-center sm:p-4 bg-inverse-surface/50 backdrop-blur-[2px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="panel-p-gate-title"
        className="w-full max-w-md overflow-hidden rounded-t-3xl sm:rounded-3xl border border-outline-variant/50 bg-surface-container-lowest shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-outline-variant/30 px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-widest text-outline mb-1">
              Painel do Profissional
            </p>
            <h2
              id="panel-p-gate-title"
              className="text-lg font-extrabold text-on-surface leading-tight"
            >
              Agenda ainda não liberada
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl text-on-surface-variant hover:bg-surface-container-high transition-colors"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 px-5 py-5 sm:px-6">
          <p className="text-sm leading-relaxed text-on-surface-variant">
            Para operar a agenda no Painel do Profissional, conclua primeiro as etapas{' '}
            <strong className="font-semibold text-on-surface">obrigatórias</strong> abaixo.
          </p>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-[10px] font-bold uppercase tracking-widest text-outline">
                Requisitos obrigatórios
              </p>
              <SetupStepTierBadge essential />
            </div>
            <ul className="space-y-2 rounded-xl border border-amber-500/25 bg-amber-500/5 p-3">
            {essentialSteps.map((step) => (
              <li key={step.label} className="flex items-center gap-2.5 text-sm">
                {step.done ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" aria-hidden />
                ) : (
                  <Circle className="h-4 w-4 shrink-0 text-outline" aria-hidden />
                )}
                <span
                  className={
                    step.done
                      ? 'text-on-surface-variant line-through'
                      : 'font-medium text-on-surface'
                  }
                >
                  {step.label}
                </span>
                {step.done ? (
                  <span className="ml-auto text-[10px] font-bold uppercase tracking-wide text-primary">
                    Ok
                  </span>
                ) : (
                  <span className="ml-auto text-[10px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-300">
                    Pendente
                  </span>
                )}
              </li>
            ))}
            </ul>
          </div>

          <p className="text-xs text-on-surface-variant">
            {pendingCount === 0
              ? 'Atualize a página se você acabou de concluir uma etapa.'
              : pendingCount === 1
                ? 'Falta 1 etapa obrigatória para liberar a agenda.'
                : `Faltam ${pendingCount} etapas obrigatórias para liberar a agenda.`}
          </p>
        </div>

        <div className="flex flex-col-reverse gap-2 border-t border-outline-variant/30 px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-xl px-4 py-2.5 text-sm font-semibold text-on-surface-variant hover:bg-surface-container-high transition-colors"
          >
            Fechar
          </button>
          <Link
            href={SETUP_HREF}
            onClick={onClose}
            className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-on-primary hover:opacity-95 transition-opacity"
          >
            Ir para configuração inicial
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
      </div>
    </div>,
    document.body,
  )
}

/** Intercepta cliques em links para `/p/dashboard/*` enquanto o setup essencial estiver pendente. */
export function BProfessionalPanelGateInterceptor() {
  const gate = useBProfessionalPanelGateOptional()
  const pathname = usePathname()

  useEffect(() => {
    if (!gate?.isBlocked || !pathname.startsWith('/b/dashboard')) return

    const shell = document.getElementById('dashboard-layout-shell')
    if (!shell) return

    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented) return
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return

      const target = e.target
      if (!(target instanceof Element)) return

      const anchor = target.closest('a[href]')
      if (!anchor || !shell.contains(anchor)) return
      if (anchor.hasAttribute('data-panel-p-bypass')) return

      const rawHref = anchor.getAttribute('href')
      if (!rawHref || !isProfessionalPanelHref(rawHref)) return

      e.preventDefault()
      e.stopPropagation()
      gate.openGate()
    }

    shell.addEventListener('click', onClick, true)
    return () => shell.removeEventListener('click', onClick, true)
  }, [gate, pathname])

  return null
}

export function BProfessionalPanelGateProvider({ children }: { children: ReactNode }) {
  const wizard = useBSetupWizardOptional()
  const [open, setOpen] = useState(false)

  const isBlocked = Boolean(wizard && !wizard.state.coreComplete)

  const openGate = useCallback(() => {
    setOpen(true)
  }, [])

  const closeGate = useCallback(() => {
    setOpen(false)
  }, [])

  const tryNavigate = useCallback(
    (href: string, navigate: (href: string) => void) => {
      if (isBlocked && isProfessionalPanelHref(href)) {
        openGate()
        return false
      }
      navigate(href)
      return true
    },
    [isBlocked, openGate],
  )

  const value = useMemo(
    (): BProfessionalPanelGateContextValue => ({
      isBlocked,
      openGate,
      tryNavigate,
    }),
    [isBlocked, openGate, tryNavigate],
  )

  if (!wizard) {
    return <>{children}</>
  }

  return (
    <Ctx.Provider value={value}>
      {children}
      {isBlocked ? <BProfessionalPanelGateModal open={open} onClose={closeGate} /> : null}
    </Ctx.Provider>
  )
}
