'use client'

import { useCallback, useEffect, useState } from 'react'
import { Eye, X } from 'lucide-react'
import { ClinicalFichaExportChrome } from '@/components/clinical-documents/ClinicalFichaExportHeaderSlot'
import { PaperSizeToggle } from '@/components/clinical-documents/ClinicalExportToolbar'
import DocumentExportActions from '@/components/clinical-documents/DocumentExportActions'
import PsicanaliseRecordForm from '@/components/clinical-documents/psicanalise/PsicanaliseRecordForm'
import PsicanaliseRecordPreview from '@/components/clinical-documents/psicanalise/PsicanaliseRecordPreview'
import type { PsicanaliseRecordPayload } from '@/lib/clinical-documents/types/psicanalise-record'
import type { PaperSize } from '@/lib/clinical-documents/types/prescription'

type PsicanaliseFichaDualPaneProps = {
  payload: PsicanaliseRecordPayload
  sectionsLocked?: boolean
  readOnly?: boolean
  hideExportActions?: boolean
  compactChrome?: boolean
  /** Oculta Baixar/Imprimir do compactChrome (export só no preview pós-finalizar). */
  hideCompactExportToolbar?: boolean
  hidePreview?: boolean
  toggleablePreview?: boolean
  onChange?: (next: PsicanaliseRecordPayload) => void
  onPrint?: (paperSize?: PaperSize) => void | Promise<void>
  onExportPdf?: (paperSize?: PaperSize) => void | Promise<void>
  isExportingPdf?: boolean
  isPrinting?: boolean
  exportPdfError?: string | null
  onModuleSave?: () => void
  isSaving?: boolean
}

export function PsicanaliseFichaDualPane({
  payload,
  sectionsLocked = false,
  readOnly = false,
  hideExportActions = false,
  compactChrome = false,
  hideCompactExportToolbar = false,
  hidePreview = false,
  toggleablePreview = false,
  onChange,
  onPrint,
  onExportPdf,
  isExportingPdf = false,
  isPrinting = false,
  exportPdfError = null,
  onModuleSave,
  isSaving = false,
}: PsicanaliseFichaDualPaneProps) {
  const [previewOpen, setPreviewOpen] = useState(false)

  const closePreview = useCallback(() => setPreviewOpen(false), [])

  useEffect(() => {
    if (!previewOpen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closePreview()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [previewOpen, closePreview])

  const showInlinePreview = !hidePreview && !toggleablePreview
  const showPreviewButton = !hidePreview && toggleablePreview
  const showCapturePreview = !hidePreview && toggleablePreview

  const setPaperSize = (paperSize: PaperSize) => {
    onChange?.({ ...payload, paperSize })
  }

  const suppressFormExports = hideExportActions || readOnly || compactChrome

  const legacyExportActions =
    !compactChrome && !hideExportActions && (onPrint || onExportPdf) ? (
      <DocumentExportActions
        onPrint={onPrint}
        onExportPdf={onExportPdf}
        isExporting={isExportingPdf}
        isPrinting={isPrinting}
        exportError={exportPdfError}
        paperSize={payload.paperSize}
        onPreview={showPreviewButton ? () => setPreviewOpen(true) : undefined}
      />
    ) : null

  const form = (
    <PsicanaliseRecordForm
      value={payload}
      onChange={onChange ?? (() => {})}
      onPrint={onPrint ?? (() => {})}
      onExportPdf={onExportPdf ?? (() => {})}
      isExportingPdf={isExportingPdf}
      isPrinting={isPrinting}
      exportPdfError={exportPdfError}
      sectionsLocked={sectionsLocked}
      hideExportActions={suppressFormExports}
      hidePaperFormat={compactChrome}
      onPreview={
        compactChrome
          ? undefined
          : showPreviewButton && !readOnly
            ? () => setPreviewOpen(true)
            : undefined
      }
      onModuleSave={readOnly ? undefined : onModuleSave}
      isSaving={isSaving}
      readOnly={readOnly}
    />
  )

  return (
    <div className="min-w-0 space-y-4">
      {compactChrome && !hideCompactExportToolbar && onPrint && onExportPdf ? (
        <ClinicalFichaExportChrome
          paperSize={payload.paperSize}
          onPaperSizeChange={setPaperSize}
          onDownloadPdf={(size) => {
            setPaperSize(size)
            return onExportPdf?.(size)
          }}
          onPrint={(size) => {
            setPaperSize(size)
            return onPrint?.(size)
          }}
          onPreview={showPreviewButton ? () => setPreviewOpen(true) : undefined}
          isExporting={isExportingPdf}
          isPrinting={isPrinting}
          exportError={exportPdfError}
        />
      ) : null}

      {!compactChrome && readOnly && legacyExportActions ? (
        <div>{legacyExportActions}</div>
      ) : null}

      {showCapturePreview ? (
        <div
          aria-hidden
          className="pointer-events-none fixed top-0 -left-[10000px] z-[-1] w-full max-w-[var(--clinical-page-max-w,210mm)] opacity-0"
        >
          <PsicanaliseRecordPreview data={payload} />
        </div>
      ) : null}
      <div
        className={
          showInlinePreview
            ? 'grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,0.65fr)]'
            : 'min-w-0'
        }
      >
        {form}
        {showInlinePreview ? (
          <aside className="min-w-0 overflow-x-hidden opacity-95">
            <PsicanaliseRecordPreview data={payload} />
          </aside>
        ) : null}
      </div>

      {showPreviewButton && previewOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-3 backdrop-blur-sm sm:items-center sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="psicanalise-ficha-preview-title"
          onClick={closePreview}
        >
          <div
            className={`flex max-h-[min(92dvh,900px)] w-full flex-col overflow-hidden rounded-2xl border border-outline-variant/40 bg-surface shadow-xl ${
              payload.paperSize === 'a5' ? 'max-w-[calc(148mm+2rem)]' : 'max-w-3xl'
            }`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex shrink-0 items-center justify-between gap-3 border-b border-outline-variant/30 px-4 py-3 sm:px-5">
              <div className="flex min-w-0 items-center gap-2">
                <Eye className="h-4 w-4 shrink-0 text-primary" aria-hidden />
                <h2
                  id="psicanalise-ficha-preview-title"
                  className="truncate text-sm font-bold text-on-surface"
                >
                  Pré-visualização da ficha
                </h2>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {!readOnly ? (
                  <PaperSizeToggle
                    value={payload.paperSize === 'a5' ? 'a5' : 'a4'}
                    onChange={setPaperSize}
                    size="sm"
                  />
                ) : null}
                <button
                  type="button"
                  onClick={closePreview}
                  className="cursor-pointer rounded-lg p-1.5 text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface"
                  aria-label="Fechar pré-visualização"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3 sm:p-4">
              <PsicanaliseRecordPreview data={payload} />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
