'use client'

import { useEffect, useRef } from 'react'
import { isNativeCapacitor } from '@/lib/mobile/is-native-capacitor'
import {
  ensurePushNotificationChannel,
  requestPushPermissions,
  waitForPushPlugin,
} from '@/lib/mobile/push-plugin'

/**
 * Fallback: pede permissão de push na primeira tela remota (ex.: /login),
 * caso o bootstrap local não tenha rodado ou o usuário negou antes.
 */
export function MobilePushPermissionGate() {
  const asked = useRef(false)

  useEffect(() => {
    if (!isNativeCapacitor() || asked.current) return

    let cancelled = false

    async function run() {
      const push = await waitForPushPlugin()
      if (cancelled || !push) return
      asked.current = true
      await ensurePushNotificationChannel(push)
      await requestPushPermissions(push)
    }

    void run()
    return () => {
      cancelled = true
    }
  }, [])

  return null
}
