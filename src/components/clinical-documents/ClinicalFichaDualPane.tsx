'use client'

import { useCallback, useDeferredValue, useEffect, useState } from 'react'
import { Eye, X } from 'lucide-react'
import { ClinicalFichaExportChrome } from '@/components/clinical-documents/ClinicalFichaExportHeaderSlot'
import { PaperSizeToggle } from '@/components/clinical-documents/ClinicalExportToolbar'
import DocumentExportActions from '@/components/clinical-documents/DocumentExportActions'
import ClinicalRecordForm from '@/components/clinical-documents/ClinicalRecordForm'
import ClinicalRecordPreview from '@/components/clinical-documents/ClinicalRecordPreview'
import type { ClinicalRecordPayload } from '@/lib/clinical-documents/types/clinical-record'
import type { PaperSize } from '@/lib/clinical-documents/types/prescription'

type ClinicalFichaDualPaneProps = {
  payload: ClinicalRecordPayload
  sectionsLocked?: boolean
  /** Somente visualização (fieldset desabilitado). */
  readOnly?: boolean
  hideExportActions?: boolean
  /** Toolbar compacta no topo; esconde formato e botões do rodapé. */
  compactChrome?: boolean
  /** Oculta a toolbar Baixar/Imprimir do compactChrome (export só no preview pós-finalizar). */
  hideCompactExportToolbar?: boolean
  /** Oculta a coluna de pré-visualização. */
  hidePreview?: boolean
  /** Pré-visualização em pop-up (ex.: atendimento). */
  toggleablePreview?: boolean
  /** Oculta cabeçalho/logo no formulário (dados do cadastro). */
  hideCadastroSections?: boolean
  onChange?: (next: ClinicalRecordPayload) => void
  onPrint?: (paperSize?: PaperSize) => void | Promise<void>
  onExportPdf?: (paperSize?: PaperSize) => void | Promise<void>
  isExportingPdf?: boolean
  isPrinting?: boolean
  exportPdfError?: string | null
  onModuleSave?: () => void
  isSaving?: boolean
}

/** Formulário da ficha; pré-visualização ao lado ou em pop-up. */
export function ClinicalFichaDualPane({
  payload,
  sectionsLocked = false,
  readOnly = false,
  hideExportActions = false,
  compactChrome = false,
  hideCompactExportToolbar = false,
  hidePreview = false,
  toggleablePreview = false,
  hideCadastroSections = false,
  onChange,
  onPrint,
  onExportPdf,
  isExportingPdf = false,
  isPrinting = false,
  exportPdfError = null,
  onModuleSave,
  isSaving = false,
}: ClinicalFichaDualPaneProps) {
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
  const previewPayload = useDeferredValue(payload)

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
        onPreview={showPreviewButton ? () => setPreviewOpen(true) : undefined}
      />
    ) : null

  const form = (
    <ClinicalRecordForm
      value={payload}
      onChange={onChange ?? (() => {})}
      onPrint={onPrint ?? (() => {})}
      onExportPdf={onExportPdf ?? (() => {})}
      isExportingPdf={isExportingPdf}
      isPrinting={isPrinting}
      exportPdfError={exportPdfError}
      sectionsLocked={sectionsLocked}
      hideCadastroSections={hideCadastroSections}
      hideExportActions={suppressFormExports}
      hidePaperFormat={compactChrome}
      readOnly={readOnly}
      onPreview={
        compactChrome
          ? undefined
          : showPreviewButton && !readOnly
            ? () => setPreviewOpen(true)
            : undefined
      }
      onModuleSave={readOnly ? undefined : onModuleSave}
      isSaving={isSaving}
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
          <ClinicalRecordPreview data={previewPayload} embedded />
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
            <ClinicalRecordPreview data={previewPayload} />
          </aside>
        ) : null}
      </div>

      {showPreviewButton && previewOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-3 backdrop-blur-sm sm:items-center sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-labelledby="clinical-ficha-preview-title"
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
                  id="clinical-ficha-preview-title"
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
              <ClinicalRecordPreview data={previewPayload} embedded capturePrintRoot={false} />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
