'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Eye, FileDown, Loader2, Printer } from 'lucide-react'
import type { PaperSize } from '@/lib/clinical-documents/types/prescription'

export type ClinicalExportToolbarProps = {
  paperSize: PaperSize
  onPaperSizeChange: (size: PaperSize) => void
  onDownloadPdf: (paperSize: PaperSize) => void | Promise<void>
  onPrint: (paperSize: PaperSize) => void | Promise<void>
  onPreview?: () => void
  isExporting?: boolean
  isPrinting?: boolean
  exportError?: string | null
  disabled?: boolean
  className?: string
}

const PAPER_OPTIONS = [
  { id: 'a4' as const, label: 'A4' },
  { id: 'a5' as const, label: 'A5' },
] as const

export function PaperSizeToggle({
  value,
  onChange,
  disabled = false,
  size = 'md',
}: {
  value: PaperSize
  onChange: (size: PaperSize) => void
  disabled?: boolean
  size?: 'sm' | 'md'
}) {
  const pad = size === 'sm' ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs'
  return (
    <div
      className="inline-flex items-center rounded-lg border border-outline-variant/50 bg-surface p-0.5"
      role="group"
      aria-label="Formato do papel"
    >
      {PAPER_OPTIONS.map((option) => {
        const selected = value === option.id
        return (
          <button
            key={option.id}
            type="button"
            aria-pressed={selected}
            disabled={disabled}
            onClick={() => onChange(option.id)}
            className={`cursor-pointer rounded-md font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${pad} ${
              selected
                ? 'bg-on-surface text-surface'
                : 'text-on-surface-variant hover:bg-surface-container'
            }`}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}

/**
 * Toolbar compacta: Baixar/Imprimir + Visualizar.
 * Formato A4/A5 fica no diálogo de exportar e no modal de pré-visualização.
 */
export function ClinicalExportToolbar({
  paperSize,
  onPaperSizeChange,
  onDownloadPdf,
  onPrint,
  onPreview,
  isExporting = false,
  isPrinting = false,
  disabled = false,
  className = '',
}: ClinicalExportToolbarProps) {
  const [choiceOpen, setChoiceOpen] = useState(false)
  const busy = isExporting || isPrinting
  const actionsDisabled = busy || disabled

  return (
    <div className={className}>
      <div className="flex flex-nowrap items-center gap-1.5 sm:gap-2">
        <button
          type="button"
          onClick={() => setChoiceOpen(true)}
          disabled={actionsDisabled}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-inverse-surface px-3 py-1.5 text-xs font-semibold text-inverse-on-surface transition-colors hover:bg-on-surface hover:text-surface disabled:cursor-not-allowed disabled:opacity-60"
        >
          {busy ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />
          ) : (
            <FileDown className="h-3.5 w-3.5" aria-hidden />
          )}
          <span className="hidden sm:inline">
            {isExporting
              ? 'Gerando…'
              : isPrinting
                ? 'Preparando…'
                : 'Baixar/Imprimir'}
          </span>
          <span className="sm:hidden">
            {isExporting ? '…' : isPrinting ? '…' : 'PDF'}
          </span>
        </button>

        {onPreview ? (
          <button
            type="button"
            onClick={onPreview}
            disabled={busy}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface disabled:cursor-not-allowed disabled:opacity-60"
            aria-label="Visualizar"
            title="Visualizar"
          >
            <Eye className="h-3.5 w-3.5" aria-hidden />
            <span className="hidden md:inline">Visualizar</span>
          </button>
        ) : null}
      </div>

      <ExportChoiceDialog
        open={choiceOpen}
        isPending={busy}
        paperSize={paperSize}
        onDownload={(size) => {
          onPaperSizeChange(size)
          setChoiceOpen(false)
          void onDownloadPdf(size)
        }}
        onPrint={(size) => {
          onPaperSizeChange(size)
          setChoiceOpen(false)
          void onPrint(size)
        }}
        onCancel={() => setChoiceOpen(false)}
      />
    </div>
  )
}

function ExportChoiceDialog({
  open,
  isPending,
  paperSize,
  onDownload,
  onPrint,
  onCancel,
}: {
  open: boolean
  isPending: boolean
  paperSize: PaperSize
  onDownload: (size: PaperSize) => void
  onPrint: (size: PaperSize) => void
  onCancel: () => void
}) {
  const [mounted, setMounted] = useState(false)
  const [draftSize, setDraftSize] = useState<PaperSize>(paperSize)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (open) setDraftSize(paperSize)
  }, [open, paperSize])

  if (!open || !mounted) return null

  return createPortal(
    <div
      className="fixed inset-0 z-[200] flex items-end justify-center bg-inverse-surface/50 p-4 backdrop-blur-sm sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="clinical-export-choice-title"
    >
      <button
        type="button"
        className="absolute inset-0 cursor-default"
        aria-label="Fechar"
        onClick={() => !isPending && onCancel()}
      />
      <div className="relative z-10 m-0 w-full max-w-sm rounded-t-3xl border border-outline-variant/40 bg-surface-container-lowest p-6 shadow-ambient pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:rounded-3xl sm:pb-6">
        <h2
          id="clinical-export-choice-title"
          className="text-base font-bold text-on-surface"
        >
          Como deseja exportar?
        </h2>
        <p className="mt-1.5 text-sm text-on-surface-variant">
          Escolha o formato e baixe o PDF ou abra a impressão.
        </p>

        <div className="mt-4">
          <p className="mb-2 text-xs font-medium text-on-surface-variant">Formato</p>
          <PaperSizeToggle
            value={draftSize}
            onChange={setDraftSize}
            disabled={isPending}
          />
        </div>

        <div className="mt-5 flex flex-col gap-2">
          <button
            type="button"
            onClick={() => onDownload(draftSize)}
            disabled={isPending}
            className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-on-surface px-4 py-2.5 text-sm font-semibold text-surface transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <FileDown className="h-4 w-4" aria-hidden />
            Baixar PDF ({draftSize.toUpperCase()})
          </button>
          <button
            type="button"
            onClick={() => onPrint(draftSize)}
            disabled={isPending}
            className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-outline-variant px-4 py-2.5 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-variant/50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Printer className="h-4 w-4" aria-hidden />
            Somente imprimir
          </button>
          <button
            type="button"
            onClick={onCancel}
            disabled={isPending}
            className="inline-flex w-full cursor-pointer items-center justify-center rounded-xl px-4 py-2.5 text-sm font-medium text-on-surface-variant transition-colors hover:bg-surface-container disabled:cursor-not-allowed disabled:opacity-50"
          >
            Cancelar
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
