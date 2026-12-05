'use client'

import { Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import { BSetupWizardStepBanner } from './BSetupWizardBanners'

function BSetupWizardStepBannerInner() {
  const searchParams = useSearchParams()
  if (searchParams.get('setup') !== '1') return null
  return <BSetupWizardStepBanner />
}

export function BSetupWizardStepBannerGate() {
  return (
    <Suspense fallback={null}>
      <BSetupWizardStepBannerInner />
    </Suspense>
  )
}
