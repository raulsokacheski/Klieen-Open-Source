'use client'

import { type ReactNode } from 'react'
import { BSetupWizardProvider } from './BSetupWizardProvider'
import { BSetupWizardDismissedBanner } from './BSetupWizardBanners'
import {
  BProfessionalPanelGateInterceptor,
  BProfessionalPanelGateProvider,
} from './BProfessionalPanelGateContext'
import type { BSetupWizardContext } from '@/lib/actions/b-setup-wizard'

/** Provider no layout B — sidebar, topbar e páginas compartilham o contexto. */
export function BSetupWizardProviderShell({
  initial,
  children,
}: {
  initial: BSetupWizardContext
  children: ReactNode
}) {
  return (
    <BSetupWizardProvider initial={initial}>
      <BProfessionalPanelGateProvider>
        <BProfessionalPanelGateInterceptor />
        {children}
      </BProfessionalPanelGateProvider>
    </BSetupWizardProvider>
  )
}

export function BSetupWizardMainExtras() {
  return <BSetupWizardDismissedBanner className="mb-4 sm:mb-6" />
}

/** @deprecated Use BSetupWizardProviderShell no layout + BSetupWizardMainExtras no main. */
export function BSetupWizardShell({
  initial,
  children,
}: {
  initial: BSetupWizardContext
  children: ReactNode
}) {
  return (
    <BSetupWizardProviderShell initial={initial}>
      <BSetupWizardMainExtras />
      {children}
    </BSetupWizardProviderShell>
  )
}
