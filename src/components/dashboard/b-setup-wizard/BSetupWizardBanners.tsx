'use client'

import Link from 'next/link'
import { ArrowRight, Sparkles } from 'lucide-react'
import { useBSetupWizardOptional } from './BSetupWizardProvider'
import { SetupStepTierBadge } from '@/components/dashboard/initial-setup/SetupStepTierBadge'
import { getSetupStepPresentation } from '@/lib/initial-setup/step-copy'

export function BSetupWizardDismissedBanner({ className = '' }: { className?: string }) {
  const wizard = useBSetupWizardOptional()
  if (!wizard?.state.showDismissedBanner) return null

  const { state } = wizard
  const essentialPending = state.essentialTotal - state.essentialCompletedCount

  return (
    <div
      className={`flex flex-col gap-3 rounded-2xl border border-amber-500/25 bg-amber-500/8 px-4 py-3 sm:flex-row sm:items-center sm:justify-between ${className}`}
      role="status"
    >
      <div className="flex min-w-0 items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-800 dark:text-amber-300">
          <Sparkles className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <p className="text-sm font-semibold text-on-surface">Configuração incompleta</p>
            {essentialPending > 0 ? <SetupStepTierBadge essential /> : null}
          </div>
          <p className="text-xs text-on-surface-variant">
            {essentialPending > 0
              ? `${essentialPending} ${essentialPending === 1 ? 'obrigatória pendente' : 'obrigatórias pendentes'} para liberar o Painel P · ${state.completedCount} de ${state.totalSteps} concluídas.`
              : `${state.completedCount} de ${state.totalSteps} etapas concluídas — continue em Configuração inicial.`}
          </p>
        </div>
      </div>
      <Link
        href="/b/dashboard/configuracao-inicial"
        className="inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-xs font-bold text-on-primary hover:opacity-95 transition-opacity"
      >
        Continuar
        <ArrowRight className="h-3.5 w-3.5" />
      </Link>
    </div>
  )
}

export function BSetupWizardStepBanner() {
  const wizard = useBSetupWizardOptional()
  if (!wizard?.state.isIncomplete) return null

  const step = wizard.state.steps[wizard.state.currentStepIndex]
  if (!step || step.status === 'complete') return null

  const presentation = getSetupStepPresentation(step.id, wizard.counts, step.status)

  return (
    <div
      className="mb-4 flex flex-col gap-2 rounded-2xl border border-primary/25 bg-primary/5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
      role="status"
    >
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-[10px] font-bold uppercase tracking-widest text-primary">
            Configuração inicial · etapa {step.stepNumber} de {wizard.state.totalSteps}
          </p>
          <SetupStepTierBadge essential={step.essential} />
        </div>
        <p className="text-sm font-semibold text-on-surface">{step.label}</p>
        <p className="text-xs text-on-surface-variant">{presentation.description}</p>
        <p className="mt-1 text-xs font-medium text-primary/90">{presentation.bannerHint}</p>
      </div>
      <Link
        href="/b/dashboard/configuracao-inicial"
        className="inline-flex shrink-0 cursor-pointer items-center gap-1 text-xs font-semibold text-primary hover:underline"
      >
        Voltar ao passo a passo
        <ArrowRight className="h-3.5 w-3.5" />
      </Link>
    </div>
  )
}
