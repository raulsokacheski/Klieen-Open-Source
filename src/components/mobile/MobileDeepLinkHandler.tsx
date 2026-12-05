'use client'

import { useEffect } from 'react'

type AppPlugin = {
  addListener: (
    event: string,
    cb: (data: { url: string }) => void,
  ) => Promise<{ remove: () => void }> | { remove: () => void }
}

function resolveAppPlugin(): AppPlugin | undefined {
  const cap = window.Capacitor
  if (!cap) return undefined

  const fromPlugins = (cap.Plugins as { App?: AppPlugin } | undefined)?.App
  if (fromPlugins && typeof fromPlugins.addListener === 'function') return fromPlugins

  if (typeof cap.registerPlugin === 'function') {
    try {
      const registered = cap.registerPlugin('App') as AppPlugin
      if (registered && typeof registered.addListener === 'function') return registered
    } catch {
      /* ignore */
    }
  }
  return undefined
}

function closeCustomTab(): void {
  const Browser = (window.Capacitor?.Plugins as { Browser?: { close?: () => Promise<void> } } | undefined)
    ?.Browser
  if (typeof Browser?.close === 'function') {
    void Browser.close().catch(() => undefined)
    return
  }
  if (typeof window.Capacitor?.nativePromise === 'function') {
    void window.Capacitor.nativePromise('Browser', 'close').catch(() => undefined)
  }
}

function navigateFromDeepLink(url: string): void {
  try {
    const parsed = new URL(url)
    if (parsed.protocol === 'klieen-dev:' || parsed.protocol === 'klieen:') {
      const qs = parsed.search || ''
      const path =
        parsed.host === 'auth'
          ? `/auth${parsed.pathname.startsWith('/') ? parsed.pathname : `/${parsed.pathname}`}`
          : parsed.pathname?.startsWith('/auth')
            ? parsed.pathname
            : '/auth/callback'
      window.location.assign(`${path}${qs}`)
      return
    }
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      if (
        parsed.pathname.startsWith('/auth/callback') ||
        parsed.pathname.startsWith('/login')
      ) {
        window.location.assign(`${parsed.pathname}${parsed.search}`)
      }
    }
  } catch {
    /* ignore malformed */
  }
}

/**
 * Deep links OAuth: klieen://auth/callback… → WebView /auth/callback (sessão no app).
 * MainActivity também trata o intent nativamente; este handler cobre o bridge JS.
 */
export function MobileDeepLinkHandler() {
  useEffect(() => {
    if (typeof window === 'undefined') return

    const App = resolveAppPlugin()
    if (!App?.addListener) return

    let handle: { remove: () => void } | undefined
    let cancelled = false

    void (async () => {
      const listener = await App.addListener('appUrlOpen', ({ url }) => {
        closeCustomTab()
        navigateFromDeepLink(url)
      })
      if (!cancelled) handle = listener
      else listener.remove()
    })()

    return () => {
      cancelled = true
      handle?.remove()
    }
  }, [])

  return null
}
