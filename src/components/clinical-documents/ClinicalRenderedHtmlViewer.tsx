'use client'

import type { ReactNode } from 'react'
import { ClinicalDocumentChrome } from '@/components/clinical-documents/ClinicalDocumentChrome'
import { ClinicalStoredDocumentExportBar } from '@/components/clinical-documents/ClinicalStoredDocumentExportBar'
import { DocumentPaperFrame } from '@/components/clinical-documents/DocumentPaperFrame'
import type { StoredClinicalExportParams } from '@/lib/clinical-documents/pdf/export-stored-clinical-document'
import type { PaperSize } from '@/lib/clinical-documents/types/prescription'
import { sanitizeClinicalHtml } from '@/lib/security/sanitize-clinical-html'

type ClinicalRenderedHtmlViewerProps = {
  html: string
  printRootId?: string
  paperSize?: PaperSize
  className?: string
  title?: string
  statusLabel?: string | null
  onBack?: () => void
  headerActions?: ReactNode
  storedExport?: StoredClinicalExportParams & { filenameBase: string }
}

/**
 * Visualização do HTML persistido — local oficial para baixar/imprimir
 * depois que o documento já foi salvo (e finalizado, no caso de receita).
 */
export function ClinicalRenderedHtmlViewer({
  html,
  printRootId,
  paperSize = 'a4',
  className = '',
  title,
  statusLabel,
  onBack,
  headerActions,
  storedExport,
}: ClinicalRenderedHtmlViewerProps) {
  const safeHtml = sanitizeClinicalHtml(html)
  if (!safeHtml) {
    return (
      <p className="rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-4 text-sm italic text-on-surface-variant">
        Pré-visualização indisponível — use o modo edição.
      </p>
    )
  }

  const paperSizeValue = paperSize === 'a5' ? 'a5' : 'a4'
  const exportBar = storedExport ? (
    <ClinicalStoredDocumentExportBar
      exportParams={{
        source: storedExport.source,
        id: storedExport.id,
        documentType: storedExport.documentType,
      }}
      filenameBase={storedExport.filenameBase}
      paperSize={paperSize}
    />
  ) : null
  const actions =
    headerActions || exportBar ? (
      <>
        {headerActions}
        {exportBar}
      </>
    ) : null

  return (
    <div className={className}>
      {onBack && title ? (
        <ClinicalDocumentChrome
          title={title}
          onBack={onBack}
          statusLabel={statusLabel}
          actions={actions}
        />
      ) : actions ? (
        <div className="sticky top-0 z-30 -mx-1 flex justify-end border-b border-outline-variant/30 bg-surface/95 px-2 py-2 backdrop-blur-md supports-[backdrop-filter]:bg-surface/80">
          {actions}
        </div>
      ) : null}

      <div className="flex justify-center px-1 pb-8 pt-4">
        <DocumentPaperFrame paperSize={paperSizeValue}>
          <div
            className="clinical-rendered-html-viewer bg-white shadow-sm"
            data-paper-size={paperSize}
            data-print-root={printRootId}
            dangerouslySetInnerHTML={{ __html: safeHtml }}
          />
        </DocumentPaperFrame>
      </div>
    </div>
  )
}
