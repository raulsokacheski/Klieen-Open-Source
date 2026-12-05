'use client'

import { buildPdfFilename } from '@/lib/clinical-documents/pdf/build-pdf-filename'
import type { PaperSize } from '@/lib/clinical-documents/types/prescription'
import type { ClinicalDocumentType } from '@/lib/clinical-documents/types/specialty-context'

export type StoredClinicalExportParams = {
  source: 'ficha' | 'document'
  id: string
  documentType?: ClinicalDocumentType
}

export async function fetchStoredClinicalPdfBlob(
  params: StoredClinicalExportParams,
): Promise<Blob> {
  const response = await fetch('/api/clinical-documents/export-pdf', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      source: params.source,
      id: params.id,
      documentType: params.documentType,
    }),
  })

  if (!response.ok) {
    const payload = (await response.json().catch(() => null)) as { error?: string } | null
    throw new Error(payload?.error ?? 'Erro ao gerar PDF.')
  }

  return response.blob()
}

export async function downloadStoredClinicalPdf(
  params: StoredClinicalExportParams,
  filenameBase: string,
  paperSize: PaperSize = 'a4',
): Promise<void> {
  const blob = await fetchStoredClinicalPdfBlob(params)
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = buildPdfFilename(filenameBase, paperSize)
  anchor.click()
  URL.revokeObjectURL(url)
}

/** Abre PDF em nova aba e dispara impressão. */
export function printStoredClinicalPdfBlob(blob: Blob): void {
  const url = URL.createObjectURL(blob)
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

  window.setTimeout(() => {
    try {
      printWindow.focus()
      printWindow.print()
    } catch {
      // PDF visível na aba — usuário pode imprimir manualmente.
    }
  }, 600)

  printWindow.addEventListener('afterprint', () => window.setTimeout(cleanup, 0))
  window.setTimeout(cleanup, 120_000)
}
