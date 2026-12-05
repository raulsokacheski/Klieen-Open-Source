/**
 * Abre URL fora do WebView (Chrome Custom Tabs).
 *
 * Ordem:
 * 1. window.KlieenNative.openUrl — MainActivity (mais confiável no conteúdo remoto)
 * 2. Capacitor.Plugins.Browser / registerPlugin / nativePromise
 */

type BrowserOpen = (opts: { url: string; presentationStyle?: string }) => Promise<void>

function asBrowserOpen(value: unknown): BrowserOpen | undefined {
  if (!value || typeof value !== 'object') return undefined
  const open = (value as { open?: unknown }).open
  return typeof open === 'function' ? (open as BrowserOpen) : undefined
}

function openViaKlieenNative(url: string): boolean {
  const native = window.KlieenNative
  if (!native || typeof native.openUrl !== 'function') return false
  native.openUrl(url)
  return true
}

function resolveBrowserOpen(): BrowserOpen | undefined {
  const cap = window.Capacitor
  if (!cap) return undefined

  const fromPlugins = asBrowserOpen(
    (cap.Plugins as { Browser?: unknown } | undefined)?.Browser,
  )
  if (fromPlugins) return fromPlugins

  if (typeof cap.registerPlugin === 'function') {
    try {
      const registered = cap.registerPlugin('Browser')
      const open = asBrowserOpen(registered)
      if (open) return open
    } catch {
      /* ignore */
    }
  }

  if (typeof cap.nativePromise === 'function') {
    return async (opts) => {
      await cap.nativePromise!('Browser', 'open', opts)
    }
  }

  return undefined
}

/** Abre OAuth/Google fora do WebView. Retorna false só se nenhum caminho nativo existir. */
export async function openNativeBrowser(
  url: string,
  timeoutMs = 3000,
): Promise<boolean> {
  if (openViaKlieenNative(url)) return true

  const started = Date.now()
  for (;;) {
    if (openViaKlieenNative(url)) return true

    const open = resolveBrowserOpen()
    if (open) {
      await open({ url, presentationStyle: 'popover' })
      return true
    }
    if (Date.now() - started >= timeoutMs) return false
    await new Promise((r) => setTimeout(r, 50))
  }
}
