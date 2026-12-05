'use client'

import { MobileBackButtonHandler } from '@/components/mobile/MobileBackButtonHandler'
import { MobilePushBootstrap } from '@/components/mobile/MobilePushBootstrap'

/** Shell Capacitor no dashboard — push + hardware back (deep links no root layout). */
export function MobileCapacitorShell() {
  return (
    <>
      <MobilePushBootstrap />
      <MobileBackButtonHandler />
    </>
  )
}
