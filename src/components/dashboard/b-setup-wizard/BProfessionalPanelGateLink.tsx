'use client'

import { type ReactNode } from 'react'
import Link from 'next/link'
import { LayoutDashboard } from 'lucide-react'
import { useBProfessionalPanelGateOptional } from './BProfessionalPanelGateContext'
import { useBSetupWizardOptional } from './BSetupWizardProvider'

function GateModalTrigger({
  className,
  children,
  onOpen,
}: {
  className: string
  children: ReactNode
  onOpen: () => void
}) {
  return (
    <button type="button" onClick={onOpen} className={`${className} cursor-pointer text-left`}>
      {children}
    </button>
  )
}

type Props = {
  className?: string
  compact?: boolean
}

export function BProfessionalPanelGateLink({ className = '', compact = false }: Props) {
  const wizard = useBSetupWizardOptional()
  const gate = useBProfessionalPanelGateOptional()

  const baseClass =
    className ||
    'sidebar-nav-item flex items-center gap-2 w-full rounded-xl px-3 py-2 text-sm font-medium text-on-surface-variant hover:bg-surface-container-highest/50 dark:hover:bg-surface-container-highest/50 hover:text-primary transition-colors group-data-[compact=true]/sidebar-shell:justify-center'

  const label = !compact ? (
    <span className="sidebar-label flex-1 group-data-[compact=true]/sidebar-shell:hidden">
      Painel do Profissional
    </span>
  ) : (
    <span className="truncate">Painel P</span>
  )

  if (!wizard || !wizard.state.coreComplete) {
    return (
      <GateModalTrigger className={baseClass} onOpen={() => gate?.openGate()}>
        <LayoutDashboard className="w-4 h-4 shrink-0" />
        {label}
      </GateModalTrigger>
    )
  }

  return (
    <Link href="/p/dashboard/home" className={baseClass}>
      <LayoutDashboard className="w-4 h-4 shrink-0" />
      {label}
    </Link>
  )
}

export function BProfessionalPanelGateButton({
  className = '',
  label = 'Ir para o Painel P',
}: {
  className?: string
  label?: string
}) {
  const wizard = useBSetupWizardOptional()
  const gate = useBProfessionalPanelGateOptional()

  if (!wizard || !wizard.state.coreComplete) {
    return (
      <button
        type="button"
        onClick={() => gate?.openGate()}
        className={
          className ||
          'inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-xs font-bold text-on-primary hover:opacity-95 transition-opacity'
        }
      >
        {label}
        <LayoutDashboard className="h-3.5 w-3.5" />
      </button>
    )
  }

  return (
    <Link
      href="/p/dashboard/home"
      className={
        className ||
        'inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-xs font-bold text-on-primary hover:opacity-95 transition-opacity'
      }
    >
      {label}
      <LayoutDashboard className="h-3.5 w-3.5" />
    </Link>
  )
}
