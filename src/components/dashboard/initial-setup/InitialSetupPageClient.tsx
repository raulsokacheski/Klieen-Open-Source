'use client'

import { Suspense, useEffect } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { CheckCircle2, Sparkles } from 'lucide-react'
import { InitialSetupChecklist } from '@/components/dashboard/initial-setup/InitialSetupChecklist'
import { useBSetupWizardOptional } from '@/components/dashboard/b-setup-wizard/BSetupWizardProvider'
import {
  getSetupPageHeaderCopy,
  getWelcomeBannerMessage,
} from '@/lib/initial-setup/step-copy'

function InitialSetupPageContent() {
  const wizard = useBSetupWizardOptional()
  const router = useRouter()
  const searchParams = useSearchParams()
  const welcome = searchParams.get('welcome') === '1'

  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        router.refresh()
      }
    }, 30_000)
    return () => window.clearInterval(id)
  }, [router])

  if (!wizard) return null

  const headerCopy = getSetupPageHeaderCopy(wizard.state, welcome)
  const welcomeMessage = welcome ? getWelcomeBannerMessage(wizard.state) : null
  const isComplete = wizard.state.allComplete

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-6">
      {isComplete && (
        <div
          className="flex items-start gap-3 rounded-2xl border border-primary/25 bg-primary/5 px-4 py-3"
          role="status"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
            <CheckCircle2 className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-on-surface">Configuração concluída</p>
            <p className="text-xs text-on-surface-variant">
              Todas as etapas obrigatórias foram feitas. Revise abaixo ou use os atalhos para
              página pública, WhatsApp, link de campanha e agendamento temporário.
            </p>
          </div>
        </div>
      )}

      {welcomeMessage && (
        <div
          className="flex items-start gap-3 rounded-2xl border border-primary/25 bg-primary/5 px-4 py-3"
          role="status"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
            <Sparkles className="h-4 w-4" />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-on-surface">Bem-vindo à KLIEEN</p>
            <p className="text-xs text-on-surface-variant">{welcomeMessage}</p>
          </div>
        </div>
      )}

      <header>
        <p className="text-[10px] font-bold uppercase tracking-widest text-outline mb-1">
          Painel B
        </p>
        <h1 className="text-2xl font-extrabold text-on-surface tracking-tight sm:text-3xl">
          {headerCopy.title}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-on-surface-variant max-w-2xl">
          {headerCopy.subtitle}
        </p>
      </header>

      <InitialSetupChecklist
        state={wizard.state}
        businessSlug={wizard.businessSlug}
        welcome={welcome}
      />
    </div>
  )
}

export function InitialSetupPageClient() {
  return (
    <Suspense fallback={null}>
      <InitialSetupPageContent />
    </Suspense>
  )
}
