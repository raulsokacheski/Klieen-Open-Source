'use client'

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  useTransition,
  type ReactNode,
} from 'react'
import {
  dismissBSetupWizard,
  reopenBSetupWizard,
  type BSetupWizardContext,
} from '@/lib/actions/b-setup-wizard'
import {
  resolveInitialSetupState,
  type InitialSetupCounts,
  type InitialSetupState,
} from '@/lib/initial-setup/steps'

export type BSetupWizardContextValue = {
  businessId: string
  state: InitialSetupState & {
    isIncomplete: boolean
    showDismissedBanner: boolean
  }
  businessSlug: string
  firstProfessionalId: string | null
  counts: InitialSetupCounts
  dismissedAt: string | null
  dismissWizard: () => void
  reopenWizard: () => void
  isDismissing: boolean
  isReopening: boolean
}

const Ctx = createContext<BSetupWizardContextValue | null>(null)

export function useBSetupWizardOptional() {
  return useContext(Ctx)
}

export function useBSetupWizard() {
  const ctx = useContext(Ctx)
  if (!ctx) {
    throw new Error('useBSetupWizard must be used within BSetupWizardProvider')
  }
  return ctx
}

export function BSetupWizardProvider({
  initial,
  children,
}: {
  initial: BSetupWizardContext
  children: ReactNode
}) {
  const [dismissedAt, setDismissedAt] = useState<string | null>(initial.dismissedAt)
  const [isDismissing, startDismiss] = useTransition()
  const [isReopening, startReopen] = useTransition()

  const state = useMemo(() => {
    const resolved = resolveInitialSetupState(initial.counts)
    const isDismissed = Boolean(dismissedAt)
    return {
      ...resolved,
      isIncomplete: !resolved.allComplete,
      showDismissedBanner: !resolved.allComplete && isDismissed,
    }
  }, [initial.counts, dismissedAt])

  const dismissWizard = useCallback(() => {
    startDismiss(async () => {
      const result = await dismissBSetupWizard()
      if ('success' in result) {
        setDismissedAt(new Date().toISOString())
      }
    })
  }, [])

  const reopenWizard = useCallback(() => {
    startReopen(async () => {
      const result = await reopenBSetupWizard()
      if ('success' in result) {
        setDismissedAt(null)
      }
    })
  }, [])

  const value = useMemo(
    (): BSetupWizardContextValue => ({
      businessId: initial.businessId,
      state,
      businessSlug: initial.businessSlug,
      firstProfessionalId: initial.firstProfessionalId,
      counts: initial.counts,
      dismissedAt,
      dismissWizard,
      reopenWizard,
      isDismissing,
      isReopening,
    }),
    [
      initial.businessId,
      initial.businessSlug,
      initial.firstProfessionalId,
      initial.counts,
      state,
      dismissedAt,
      dismissWizard,
      reopenWizard,
      isDismissing,
      isReopening,
    ],
  )

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
