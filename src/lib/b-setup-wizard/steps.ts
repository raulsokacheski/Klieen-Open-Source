import type { InitialSetupCounts, InitialSetupStepId } from '@/lib/initial-setup/steps'
import { INITIAL_SETUP_STEPS } from '@/lib/initial-setup/steps'

export type BSetupWizardCounts = InitialSetupCounts

export {
  isCoreSetupComplete as isBusinessSetupComplete,
  isFullSetupComplete,
  resolveInitialSetupState,
} from '@/lib/initial-setup/steps'

export function getStepByPath(pathname: string) {
  const normalized = pathname.split('?')[0] ?? pathname

  let bestIndex = -1
  let bestBaseLen = -1

  INITIAL_SETUP_STEPS.forEach((step, index) => {
    const base = step.href.split('?')[0]!
    const matches = normalized === base || normalized.startsWith(`${base}/`)
    if (matches && base.length > bestBaseLen) {
      bestIndex = index
      bestBaseLen = base.length
    }
  })

  if (bestIndex === -1) return null
  return {
    ...INITIAL_SETUP_STEPS[bestIndex]!,
    status: 'current' as const,
    stepNumber: bestIndex + 1,
  }
}

export type { InitialSetupStepId as BSetupWizardStepId }
