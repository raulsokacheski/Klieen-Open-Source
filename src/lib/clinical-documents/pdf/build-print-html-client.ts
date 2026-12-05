'use client'

import {
  CLINICAL_PRINT_CSS,
  CLINICAL_RECORD_PDF_PAGINATION_CSS,
  clinicalPdfPageSizeStyle,
} from '@/lib/clinical-documents/pdf/clinical-print-css'
import { preparePrintClone } from '@/lib/clinical-documents/pdf/prepare-print-clone'
import type { PaperSize } from '@/lib/clinical-documents/types/prescription'

type BuildPrintHtmlOptions = {
  printRootId: string
  paperSize: PaperSize
  dataset?: Record<string, string | undefined>
}

function collectStylesheetLinks(): string {
  return Array.from(document.querySelectorAll('link[rel="stylesheet"]'))
    .map((link) => {
      const href = (link as HTMLLinkElement).href
      return href ? `<link rel="stylesheet" href="${href}" />` : ''
    })
    .filter(Boolean)
    .join('\n')
}

function collectInlineRules(): string {
  const chunks: string[] = []

  for (const sheet of Array.from(document.styleSheets)) {
    try {
      for (const rule of Array.from(sheet.cssRules)) {
        chunks.push(rule.cssText)
      }
    } catch {
      /* folha cross-origin — link permanece no head */
    }
  }

  return chunks.join('\n')
}

/** Monta HTML completo a partir do print-root no DOM (com CSS da página). */
export function buildPrintHtml({
  printRootId,
  paperSize,
  dataset,
}: BuildPrintHtmlOptions): string {
  const liveRoot = document.getElementById(printRootId)
  if (!liveRoot) {
    throw new Error('Área de impressão não encontrada.')
  }

  const clone = liveRoot.cloneNode(true) as HTMLElement
  preparePrintClone(clone, printRootId)

  const htmlAttrs = [`lang="pt-BR"`, `data-paper-size="${paperSize}"`]
  for (const [key, value] of Object.entries(dataset ?? {})) {
    if (value !== undefined) {
      htmlAttrs.push(`data-${key}="${value}"`)
    }
  }

  const isClinicalRecord = printRootId === 'clinical-record-print-root'
  const origin = window.location.origin
  const pageSizeVar = paperSize === 'a5' ? 'A5' : 'A4'
  const paginationTail = isClinicalRecord
    ? `<style id="clinical-record-pdf-pagination-tail">${CLINICAL_RECORD_PDF_PAGINATION_CSS}</style>`
    : ''
  const recordPaginationCss = isClinicalRecord ? CLINICAL_RECORD_PDF_PAGINATION_CSS : ''

  return `<!DOCTYPE html>
<html ${htmlAttrs.join(' ')}>
<head>
  <meta charset="utf-8" />
  <base href="${origin}/" />
  ${collectStylesheetLinks()}
  <style>
    html { --print-page-size: ${pageSizeVar}; }
    body { margin: 0; background: #fff; }
    ${CLINICAL_PRINT_CSS}
    ${collectInlineRules()}
    ${recordPaginationCss}
  </style>
</head>
<body>${clone.outerHTML}${paginationTail}${clinicalPdfPageSizeStyle(paperSize)}</body>
</html>`
}

/** Ficha clínica: aguarda paginação. Receita/declaração/recibo: basta o print-root existir. */
function isPrintRootReady(printRootId: string): boolean {
  const root = document.getElementById(printRootId)
  if (!root) return false

  if (printRootId !== 'clinical-record-print-root') {
    return true
  }

  const pages = root.querySelectorAll('.clinical-record-page')
  if (pages.length === 0) return false

  const needsSecondPage = root.querySelector('.clinical-record-page-break') !== null
  if (needsSecondPage && pages.length < 2) return false

  return true
}

function tryBuildPrintHtml(
  printRootId: string,
  paperSize: PaperSize,
  dataset?: Record<string, string | undefined>,
): string | null {
  try {
    if (!isPrintRootReady(printRootId)) return null
    return buildPrintHtml({ printRootId, paperSize, dataset })
  } catch {
    return null
  }
}

/** Captura HTML completo (com CSS) aguardando o print-root no DOM. */
export function captureClinicalPrintHtml(
  printRootId: string,
  paperSize: PaperSize,
  dataset?: Record<string, string | undefined>,
  options?: { timeoutMs?: number },
): Promise<string | null> {
  if (typeof document === 'undefined') return Promise.resolve(null)

  const timeoutMs = options?.timeoutMs ?? 1500
  const immediate = tryBuildPrintHtml(printRootId, paperSize, dataset)
  if (immediate) return Promise.resolve(immediate)
  if (timeoutMs <= 0) return Promise.resolve(null)

  return new Promise((resolve) => {
    const start = performance.now()

    const tick = () => {
      const html = tryBuildPrintHtml(printRootId, paperSize, dataset)
      if (html) {
        resolve(html)
        return
      }
      if (performance.now() - start >= timeoutMs) {
        resolve(null)
        return
      }
      requestAnimationFrame(tick)
    }

    tick()
  })
}
