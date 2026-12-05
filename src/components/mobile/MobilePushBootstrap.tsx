'use client'

import { useEffect, useRef } from 'react'
import { usePathname } from 'next/navigation'
import { isNativeCapacitor } from '@/lib/mobile/is-native-capacitor'
import {
  ensurePushNotificationChannel,
  postPushTokenToServer,
  readPendingFcmToken,
  requestPushPermissions,
  waitForPushPlugin,
} from '@/lib/mobile/push-plugin'

/**
 * Após login: registra token FCM no servidor.
 * Preferência: token pendente do bootstrap (Preferences / KlieenNative).
 * Fallback: listener PushNotifications se o bridge Capacitor estiver ok.
 */
export function MobilePushBootstrap() {
  const pathname = usePathname()
  const registered = useRef(false)

  useEffect(() => {
    if (!isNativeCapacitor()) return
    if (registered.current) return

    let cancelled = false
    const removers: Array<{ remove: () => void }> = []
    let retryTimer: ReturnType<typeof setTimeout> | null = null
    let pollTimer: ReturnType<typeof setInterval> | null = null
    let pollStopTimer: ReturnType<typeof setTimeout> | null = null

    async function syncToken(token: string): Promise<boolean> {
      if (cancelled || registered.current) return registered.current
      const ok = await postPushTokenToServer(token)
      if (ok) registered.current = true
      return ok
    }

    async function tryPendingToken(): Promise<boolean> {
      if (cancelled || registered.current) return registered.current
      const pending = await readPendingFcmToken()
      if (!pending) return false
      return syncToken(pending)
    }

    async function run() {
      // 1) Sincroniza token já gravado no nativo — não exige plugin Push.
      if (await tryPendingToken()) return

      const push = await waitForPushPlugin(4000)
      if (cancelled) return

      if (!push) {
        // Bridge Push ausente: continua só com polling do token nativo.
        retryTimer = setTimeout(() => {
          void tryPendingToken()
        }, 1500)
        pollTimer = setInterval(() => {
          void tryPendingToken()
        }, 2500)
        pollStopTimer = setTimeout(() => {
          if (pollTimer) clearInterval(pollTimer)
        }, 60000)
        return
      }

      try {
        await ensurePushNotificationChannel(push)
        const granted = await requestPushPermissions(push)
        if (!granted) return

        if (await tryPendingToken()) return

        const reg = await push.addListener('registration', async (token) => {
          if (cancelled || !token?.value || registered.current) return
          await syncToken(token.value)
        })
        removers.push(reg)

        const err = await push.addListener('registrationError', (payload) => {
          console.error('[push] registrationError', payload?.error ?? payload)
        })
        removers.push(err)

        const action = await push.addListener(
          'pushNotificationActionPerformed',
          (payload) => {
            const data = payload.notification?.data
            const route =
              typeof data?.route === 'string' && data.route.startsWith('/')
                ? data.route
                : '/p/dashboard/requests'
            window.location.assign(route)
          },
        )
        removers.push(action)

        await push.register()

        if (!registered.current && !cancelled) {
          retryTimer = setTimeout(() => {
            void tryPendingToken()
          }, 2000)
          pollTimer = setInterval(() => {
            void tryPendingToken()
          }, 3000)
          pollStopTimer = setTimeout(() => {
            if (pollTimer) clearInterval(pollTimer)
          }, 60000)
        }
      } catch (e) {
        console.error('[push] bootstrap sync failed', e instanceof Error ? e.message : e)
      }
    }

    void run()
    return () => {
      cancelled = true
      if (retryTimer) clearTimeout(retryTimer)
      if (pollTimer) clearInterval(pollTimer)
      if (pollStopTimer) clearTimeout(pollStopTimer)
      removers.forEach((r) => r.remove())
    }
  }, [pathname])

  return null
}
