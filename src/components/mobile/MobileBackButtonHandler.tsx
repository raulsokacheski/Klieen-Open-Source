'use client'

import { useEffect } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { useMobileNavOptional } from '@/components/dashboard/MobileNavContext'

const ROOT_PATHS = new Set([
  '/p/dashboard',
  '/p/dashboard/home',
  '/b/dashboard',
  '/b/dashboard/home',
  '/home',
  '/login',
])

type AppPlugin = {
  addListener: (
    event: string,
    cb: (info: { canGoBack: boolean }) => void,
  ) => Promise<{ remove: () => void }> | { remove: () => void }
  exitApp: () => void
}

/**
 * Hardware back no Android (Capacitor): fecha drawer → history.back → double-back exit.
 * Nunca deve voltar ao bootstrap www/ do APK com sessão ativa.
 */
export function MobileBackButtonHandler() {
  const pathname = usePathname()
  const router = useRouter()
  const mobileNav = useMobileNavOptional()

  useEffect(() => {
    if (typeof window === 'undefined') return
    const App = (window.Capacitor?.Plugins as { App?: AppPlugin } | undefined)?.App
    if (!App?.addListener) return

    let lastBackAt = 0
    let handle: { remove: () => void } | undefined
    let cancelled = false

    const setup = async () => {
      const listener = await App.addListener('backButton', ({ canGoBack }) => {
        if (mobileNav?.isOpen) {
          mobileNav.close()
          return
        }

        if (window.__KLIEEN_NATIVE__?.overlayOpen) {
          window.dispatchEvent(new CustomEvent('klieen:native-back'))
          return
        }

        if (canGoBack && window.history.length > 1) {
          window.history.back()
          return
        }

        const path = pathname || '/'
        if (!ROOT_PATHS.has(path) && (path.startsWith('/p/') || path.startsWith('/b/'))) {
          router.push(path.startsWith('/b/') ? '/b/dashboard/home' : '/p/dashboard/home')
          return
        }

        const now = Date.now()
        if (now - lastBackAt < 2000) {
          App.exitApp()
          return
        }
        lastBackAt = now
        toast.message('Pressione novamente para sair')
      })
      if (!cancelled) handle = listener
      else listener.remove()
    }

    void setup()
    return () => {
      cancelled = true
      handle?.remove()
    }
  }, [pathname, router, mobileNav])

  return null
}
