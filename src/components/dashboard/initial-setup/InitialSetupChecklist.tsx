'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { ArrowRight, CheckCircle2, ExternalLink, Sparkles } from 'lucide-react'
import { DashboardSectionHeader } from '@/components/dashboard/shared/DashboardSectionHeader'
import { BProfessionalPanelGateButton } from '@/components/dashboard/b-setup-wizard/BProfessionalPanelGateLink'
import { useBSetupWizardOptional } from '@/components/dashboard/b-setup-wizard/BSetupWizardProvider'
import { SetupStepTierBadge } from '@/components/dashboard/initial-setup/SetupStepTierBadge'
import {
  getChecklistHeaderCopy,
  getSetupQuickLinkGroups,
  getSetupStepPresentation,
  type SetupQuickLink,
} from '@/lib/initial-setup/step-copy'
import type { InitialSetupCounts, InitialSetupState } from '@/lib/initial-setup/steps'

type ChecklistProps = {
  state: InitialSetupState
  businessSlug: string
  className?: string
  welcome?: boolean
}

function stepHref(href: string): string {
  return `${href}${href.includes('?') ? '&' : '?'}setup=1`
}

function SetupQuickLinkRow({ link }: { link: SetupQuickLink }) {
  const LinkIcon = link.icon
  return (
    <Link
      href={link.href}
      className="group flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 transition-colors hover:bg-primary/5"
    >
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-container-high text-on-surface-variant group-hover:bg-primary/10 group-hover:text-primary">
        <LinkIcon className="h-4 w-4" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-sm font-semibold text-on-surface group-hover:text-primary">{link.label}</p>
          <span
            className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
              link.ready
                ? 'bg-primary/10 text-primary'
                : 'bg-surface-container-high text-on-surface-variant'
            }`}
          >
            {link.statusLabel}
          </span>
        </div>
        <p className="mt-0.5 text-xs leading-snug text-on-surface-variant">{link.description}</p>
      </div>
      <ArrowRight className="h-4 w-4 shrink-0 text-outline group-hover:text-primary" aria-hidden />
    </Link>
  )
}

const EMPTY_COUNTS: InitialSetupCounts = {
  locationsTotal: 0,
  mainLocationConfigured: false,
  servicesCount: 0,
  professionalsCount: 0,
  gestaoReady: false,
  publicPageReady: false,
  whatsappConnected: false,
}

export function InitialSetupChecklist({
  state,
  businessSlug,
  className = '',
  welcome = false,
}: ChecklistProps) {
  const wizard = useBSetupWizardOptional()
  const currentStep = state.steps[state.currentStepIndex]
  const headerCopy = getChecklistHeaderCopy(state, welcome)
  const quickLinkGroups = getSetupQuickLinkGroups(wizard?.counts ?? EMPTY_COUNTS, {
    firstProfessionalId: wizard?.firstProfessionalId ?? null,
  })

  return (
    <section
      className={`rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-4 sm:p-5 ${className}`}
      aria-label="Configuração inicial"
    >
      <DashboardSectionHeader
        kicker="Passo a passo"
        title={headerCopy.title}
        sub={headerCopy.subtitle}
        className="mb-4"
      />

      <div className="mb-4 flex flex-wrap items-center gap-2 text-xs text-on-surface-variant">
        <span className="rounded-lg border border-amber-500/25 bg-amber-500/10 px-2 py-1 font-semibold text-amber-900 dark:text-amber-200">
          Obrigatórias: {state.essentialCompletedCount}/{state.essentialTotal}
        </span>
      </div>

      <div
        className="mb-4 h-1.5 overflow-hidden rounded-full bg-surface-container-high"
        role="progressbar"
        aria-valuenow={state.progressPct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Progresso: ${state.completedCount} de ${state.totalSteps} etapas`}
      >
        <div
          className="h-full rounded-full bg-primary transition-all duration-300"
          style={{ width: `${state.progressPct}%` }}
        />
      </div>

      <ol className="space-y-2">
        {state.steps.map((step) => {
          const Icon = step.icon
          const isCurrent = step.status === 'current'
          const isComplete = step.status === 'complete'
          const isEssentialPending = step.essential && !isComplete
          const presentation = getSetupStepPresentation(
            step.id,
            wizard?.counts ?? EMPTY_COUNTS,
            step.status,
          )

          return (
            <li key={step.id}>
              <div
                className={`rounded-xl border px-3 py-3 transition-colors ${
                  isEssentialPending
                    ? 'border-amber-500/30 bg-amber-500/5'
                    : isCurrent
                      ? 'border-primary/35 bg-primary/5'
                      : isComplete
                        ? 'border-outline-variant/25 bg-surface-container-low/40'
                        : 'border-outline-variant/20 bg-surface-container-low/20'
                }`}
              >
                <div className="flex items-start gap-3">
                  <span
                    className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                      isComplete
                        ? 'bg-primary/10 text-primary'
                        : isCurrent
                          ? 'bg-primary/15 text-primary'
                          : 'bg-surface-container-high text-outline'
                    }`}
                  >
                    {isComplete ? (
                      <CheckCircle2 className="h-4 w-4" aria-hidden />
                    ) : (
                      <Icon className="h-4 w-4" aria-hidden />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-semibold text-on-surface">
                        {step.stepNumber}. {step.label}
                      </p>
                      <SetupStepTierBadge essential={step.essential} />
                      {isComplete && (
                        <span className="rounded-md bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-primary">
                          Concluído
                        </span>
                      )}
                      {isCurrent && (
                        <span className="rounded-md bg-amber-500/12 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-amber-800 dark:text-amber-300">
                          Agora
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-on-surface-variant">
                      {presentation.description}
                    </p>
                    <Link
                      href={stepHref(step.href)}
                      className={`mt-2 inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold transition-opacity hover:opacity-95 ${
                        isCurrent
                          ? 'bg-primary text-on-primary'
                          : isComplete
                            ? 'border border-outline-variant/40 bg-surface-container-lowest text-on-surface-variant hover:text-primary hover:border-primary/30'
                            : 'border border-primary/30 bg-primary/5 text-primary hover:bg-primary/10'
                      }`}
                    >
                      {presentation.linkLabel}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              </div>
            </li>
          )
        })}
      </ol>

      {currentStep && currentStep.status === 'current' && (
        <p className="mt-3 text-[11px] text-on-surface-variant">
          Dica: depois de salvar em cada módulo, volte aqui — o progresso atualiza automaticamente.
        </p>
      )}

      <div className="mt-5 border-t border-outline-variant/25 pt-4">
        <div className="mb-4">
          <p className="text-[10px] font-bold uppercase tracking-widest text-outline">
            Ferramentas e opcionais
          </p>
          <p className="mt-1 text-xs leading-relaxed text-on-surface-variant">
            Não bloqueiam o Painel do Profissional — use quando quiser aprimorar a operação.
          </p>
        </div>

        <div className="space-y-4">
          {quickLinkGroups.map((group) => (
            <div
              key={group.id}
              className="rounded-xl border border-outline-variant/30 bg-surface-container-low/20 overflow-hidden"
            >
              <div className="border-b border-outline-variant/20 bg-surface-container-low/50 px-3 py-2.5 sm:px-4">
                <p className="text-xs font-bold text-on-surface">{group.title}</p>
                {group.hint ? (
                  <p className="mt-0.5 text-[11px] leading-snug text-on-surface-variant">{group.hint}</p>
                ) : null}
              </div>
              <ul className="divide-y divide-outline-variant/15 px-1 py-1">
                {group.links.map((link) => (
                  <li key={link.id}>
                    <SetupQuickLinkRow link={link} />
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>

      {state.allComplete && businessSlug && (
        <div className="mt-4 flex flex-wrap gap-2 border-t border-outline-variant/25 pt-4">
          <Link
            href={`/${businessSlug}`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-primary/30 bg-surface-container-lowest px-3 py-2 text-xs font-semibold text-primary hover:bg-primary/5 transition-colors"
          >
            Ver página pública
            <ExternalLink className="h-3.5 w-3.5" />
          </Link>
          <BProfessionalPanelGateButton label="Ir para o Painel P" />
        </div>
      )}
    </section>
  )
}

export function InitialSetupHomeBanner({ className = '' }: { className?: string }) {
  const wizard = useBSetupWizardOptional()
  if (!wizard || wizard.state.allComplete) return null

  const { state } = wizard
  const essentialPending = state.essentialTotal - state.essentialCompletedCount

  return (
    <Link
      href="/b/dashboard/configuracao-inicial"
      className={`flex flex-col gap-2 rounded-2xl border border-primary/25 bg-primary/5 px-4 py-3 sm:flex-row sm:items-center sm:justify-between hover:bg-primary/8 transition-colors cursor-pointer ${className}`}
    >
      <div className="min-w-0">
        <p className="text-[10px] font-bold uppercase tracking-widest text-primary">
          Configuração inicial
        </p>
        <p className="text-sm font-semibold text-on-surface">
          {essentialPending > 0 ? (
            <>
              {essentialPending}{' '}
              {essentialPending === 1 ? 'etapa obrigatória pendente' : 'etapas obrigatórias pendentes'}
            </>
          ) : (
            'Configuração em andamento'
          )}
        </p>
        <p className="text-xs text-on-surface-variant">
          Unidades, serviços, equipe e gestão liberam o Painel do Profissional.
        </p>
      </div>
      <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-primary">
        Continuar
        <ArrowRight className="h-3.5 w-3.5" />
      </span>
    </Link>
  )
}

export function InitialSetupCompleteBanner({ className = '' }: { className?: string }) {
  const wizard = useBSetupWizardOptional()
  const router = useRouter()
  const searchParams = useSearchParams()
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    if (searchParams.get('setup') !== 'complete') return
    setVisible(true)
    router.replace('/b/dashboard/home', { scroll: false })
  }, [searchParams, router])

  if (!visible || !wizard?.businessSlug) return null

  return (
    <div
      className={`flex flex-col gap-3 rounded-2xl border border-primary/25 bg-primary/5 px-4 py-4 sm:flex-row sm:items-center sm:justify-between ${className}`}
      role="status"
    >
      <div className="flex min-w-0 items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
          <Sparkles className="h-4 w-4" />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold text-on-surface">Configuração concluída</p>
          <p className="text-xs text-on-surface-variant">
            Sua clínica está pronta. Abra a página pública para ver como seus pacientes agendam ou
            vá para o Painel do Profissional.
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2 shrink-0">
        <Link
          href={`/${wizard.businessSlug}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-primary/30 bg-surface-container-lowest px-3 py-2 text-xs font-semibold text-primary hover:bg-primary/5 transition-colors"
        >
          Ver página pública
          <ExternalLink className="h-3.5 w-3.5" />
        </Link>
        <BProfessionalPanelGateButton label="Ir para o Painel P" />
      </div>
    </div>
  )
}
