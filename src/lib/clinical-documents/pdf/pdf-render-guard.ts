import 'server-only'

import type { HTTPRequest, Page } from 'puppeteer-core'
import { inlinePdfImages } from './inline-pdf-images'
import { sanitizePdfHtmlToDom } from './sanitize-pdf-html'

/** Limite do HTML aceito para render (antes e depois da sanitização). */
export const MAX_PDF_HTML_LENGTH = 6 * 1024 * 1024

/** HTML sanitizado e autocontido (imagens em data URI), sempre em modo padrão (DOCTYPE). */
export async function prepareSafePdfHtml(html: string): Promise<string> {
  const root = sanitizePdfHtmlToDom(html)
  await inlinePdfImages(root)
  return `<!DOCTYPE html>\n${root.outerHTML}`
}

/** O documento é autocontido: só `data:` e `about:blank` podem ser carregados. */
export function isAllowedPdfRequestUrl(url: string): boolean {
  return url === 'about:blank' || url.toLowerCase().startsWith('data:')
}

/**
 * Página sem JavaScript e com toda requisição de rede/arquivo abortada no próprio Chromium
 * (defesa em profundidade caso algo escape da sanitização).
 */
export async function hardenPdfPage(page: Page, onBlocked?: (url: string) => void): Promise<void> {
  await page.setJavaScriptEnabled(false)
  await page.setRequestInterception(true)
  page.on('request', (request: HTTPRequest) => {
    if (request.isInterceptResolutionHandled()) return
    if (isAllowedPdfRequestUrl(request.url())) {
      request.continue().catch(() => undefined)
      return
    }
    onBlocked?.(request.url())
    request.abort('blockedbyclient').catch(() => undefined)
  })
}
