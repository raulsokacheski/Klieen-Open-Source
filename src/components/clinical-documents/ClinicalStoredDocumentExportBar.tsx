'use client'

import { useState } from 'react'
import { ClinicalExportToolbar } from '@/components/clinical-documents/ClinicalExportToolbar'
import {
  downloadStoredClinicalPdf,
  fetchStoredClinicalPdfBlob,
  printStoredClinicalPdfBlob,
  type StoredClinicalExportParams,
} from '@/lib/clinical-documents/pdf/export-stored-clinical-document'
import type { PaperSize } from '@/lib/clinical-documents/types/prescription'

type ClinicalStoredDocumentExportBarProps = {
  exportParams: StoredClinicalExportParams
  filenameBase: string
  paperSize?: PaperSize
  className?: string
}

/** Baixar/Imprimir unificado para documentos já salvos (preview pós-finalizar). */
export function ClinicalStoredDocumentExportBar({
  exportParams,
  filenameBase,
  paperSize: initialPaperSize = 'a4',
  className = '',
}: ClinicalStoredDocumentExportBarProps) {
  const [paperSize, setPaperSize] = useState<PaperSize>(initialPaperSize)
  const [isExporting, setIsExporting] = useState(false)
  const [isPrinting, setIsPrinting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handlePdf = async (size: PaperSize) => {
    setError(null)
    setIsExporting(true)
    try {
      await downloadStoredClinicalPdf(exportParams, filenameBase, size)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao gerar PDF.')
    } finally {
      setIsExporting(false)
    }
  }

  const handlePrint = async (size: PaperSize) => {
    setError(null)
    setIsPrinting(true)
    try {
      const blob = await fetchStoredClinicalPdfBlob(exportParams)
      printStoredClinicalPdfBlob(blob)
      void size
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao imprimir.')
    } finally {
      setIsPrinting(false)
    }
  }

  return (
    <div className={`space-y-1 ${className}`}>
      <ClinicalExportToolbar
        paperSize={paperSize}
        onPaperSizeChange={setPaperSize}
        onDownloadPdf={(size) => void handlePdf(size)}
        onPrint={(size) => void handlePrint(size)}
        isExporting={isExporting}
        isPrinting={isPrinting}
        exportError={error}
      />
      {error ? (
        <p className="text-right text-sm text-error" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  )
}
