'use client'

import { Suspense } from 'react'
import { InitialSetupCompleteBanner } from '@/components/dashboard/initial-setup/InitialSetupChecklist'

export function InitialSetupCompleteBannerGate({ className = '' }: { className?: string }) {
  return (
    <Suspense fallback={null}>
      <InitialSetupCompleteBanner className={className} />
    </Suspense>
  )
}
