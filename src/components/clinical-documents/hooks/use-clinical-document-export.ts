'use client'

import { useCallback, useState } from 'react'
import { buildPdfFilename } from '@/lib/clinical-documents/pdf/build-pdf-filename'
import { buildPrintHtml } from '@/lib/clinical-documents/pdf/build-print-html-client'
import type { PaperSize } from '@/lib/clinical-documents/types/prescription'

type ExportPdfParams = {
  printRootId: string
  paperSize: PaperSize
  dataset?: Record<string, string | undefined>
}

async function downloadPdfBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}

function isCapacitorNative(): boolean {
  if (typeof window === 'undefined') return false
  return Boolean(window.Capacitor?.isNativePlatform?.() || window.Capacitor?.Plugins)
}

/**
 * Abre o PDF em nova aba e dispara impressão (fallback quando iframe falha).
 * No Capacitor, preferir download — window.open/print costuma falhar no WebView.
 */
function printPdfViaNewTab(url: string): void {
  if (isCapacitorNative()) {
    const a = document.createElement('a')
    a.href = url
    a.download = 'documento.pdf'
    a.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
    return
  }

  const printWindow = window.open(url, '_blank', 'noopener,noreferrer')
  if (!printWindow) {
    URL.revokeObjectURL(url)
    throw new Error(
      'Não foi possível abrir o PDF para impressão. Permita pop-ups neste site e tente novamente.',
    )
  }

  let cleaned = false
  const cleanup = () => {
    if (cleaned) return
    cleaned = true
    URL.revokeObjectURL(url)
  }

  const tryPrint = () => {
    try {
      printWindow.focus()
      printWindow.print()
    } catch {
      // PDF visível na aba — o usuário pode usar Ctrl+P manualmente.
    }
  }

  window.setTimeout(tryPrint, 600)
  printWindow.addEventListener('afterprint', () => window.setTimeout(cleanup, 0))
  window.setTimeout(cleanup, 120_000)
}

/**
 * Abre o PDF em um iframe oculto e dispara o diálogo de impressão.
 * Se o iframe falhar, abre em nova aba como fallback.
 */
function printPdfBlob(blob: Blob) {
  const url = URL.createObjectURL(blob)

  const fallbackToNewTab = () => {
    printPdfViaNewTab(url)
  }

  const iframe = document.createElement('iframe')
  iframe.style.position = 'fixed'
  iframe.style.right = '0'
  iframe.style.bottom = '0'
  iframe.style.width = '0'
  iframe.style.height = '0'
  iframe.style.border = '0'
  iframe.setAttribute('aria-hidden', 'true')

  let cleaned = false
  const cleanupIframe = () => {
    if (cleaned) return
    cleaned = true
    iframe.remove()
  }

  iframe.onerror = () => {
    cleanupIframe()
    fallbackToNewTab()
  }

  iframe.onload = () => {
    const frameWindow = iframe.contentWindow
    if (!frameWindow) {
      cleanupIframe()
      fallbackToNewTab()
      return
    }

    let printed = false
    const cleanupAll = () => {
      if (cleaned) return
      cleaned = true
      URL.revokeObjectURL(url)
      iframe.remove()
    }

    frameWindow.addEventListener('afterprint', () => {
      window.setTimeout(cleanupAll, 0)
    })

    try {
      frameWindow.focus()
      frameWindow.print()
      printed = true
    } catch {
      cleanupIframe()
      // URL ainda válido para a nova aba.
      fallbackToNewTab()
      return
    }

    if (printed) {
      window.setTimeout(cleanupAll, 60_000)
    }
  }

  iframe.src = url
  document.body.appendChild(iframe)
}

async function fetchClinicalPdfBlob(params: ExportPdfParams): Promise<Blob> {
  const html = buildPrintHtml({
    printRootId: params.printRootId,
    paperSize: params.paperSize,
    dataset: params.dataset,
  })

  const response = await fetch('/api/clinical-documents/export-pdf', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      html,
      paperSize: params.paperSize,
    }),
  })

  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as { error?: string } | null
    throw new Error(payload?.error ?? 'Erro ao gerar PDF.')
  }

  return response.blob()
}

export function useClinicalDocumentExport() {
  const [isExporting, setIsExporting] = useState(false)
  const [isPrinting, setIsPrinting] = useState(false)
  const [exportError, setExportError] = useState<string | null>(null)

  const handlePrint = useCallback(async (params: ExportPdfParams) => {
    setIsPrinting(true)
    setExportError(null)

    try {
      const blob = await fetchClinicalPdfBlob(params)
      printPdfBlob(blob)
    } catch (error) {
      setExportError(error instanceof Error ? error.message : 'Erro ao imprimir.')
    } finally {
      setIsPrinting(false)
    }
  }, [])

  const handleExportPdf = useCallback(
    async (params: ExportPdfParams, filenameBase: string) => {
      setIsExporting(true)
      setExportError(null)

      try {
        const blob = await fetchClinicalPdfBlob(params)
        await downloadPdfBlob(blob, buildPdfFilename(filenameBase, params.paperSize))
      } catch (error) {
        setExportError(error instanceof Error ? error.message : 'Erro ao gerar PDF.')
      } finally {
        setIsExporting(false)
      }
    },
    [],
  )

  return {
    handlePrint,
    handleExportPdf,
    isExporting,
    isPrinting,
    exportError,
    clearExportError: () => setExportError(null),
  }
}
