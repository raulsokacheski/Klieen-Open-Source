"use client";

import { Eye, FileDown, Loader2, Printer } from "lucide-react";
import type { PaperSize } from "@/lib/clinical-documents/types/prescription";

type DocumentExportActionsProps = {
  onPrint?: () => void | Promise<void>;
  onExportPdf?: () => void | Promise<void>;
  onPreview?: () => void;
  isExporting?: boolean;
  isPrinting?: boolean;
  exportError?: string | null;
  showSave?: boolean;
  actionsDisabled?: boolean;
  className?: string;
  paperSize?: PaperSize;
  onPaperSizeChange?: (size: PaperSize) => void;
};

const PAPER_OPTIONS = [
  { id: "a4" as const, label: "A4" },
  { id: "a5" as const, label: "A5" },
] as const;

function PaperSizeToggle({
  value,
  onChange,
  disabled,
  name,
}: {
  value: PaperSize;
  onChange: (size: PaperSize) => void;
  disabled?: boolean;
  name: string;
}) {
  return (
    <div
      className="inline-flex items-center gap-2 rounded-xl border border-outline-variant bg-surface-container-lowest p-1"
      role="group"
      aria-label="Formato do papel"
    >
      <span className="hidden pl-2 text-xs font-medium text-on-surface-variant sm:inline">Papel</span>
      {PAPER_OPTIONS.map((option) => (
        <label
          key={option.id}
          className={`flex cursor-pointer items-center rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
            value === option.id
              ? "bg-on-surface text-surface"
              : "text-on-surface hover:bg-surface-container-low"
          } ${disabled ? "cursor-not-allowed opacity-60" : ""}`}
        >
          <input
            type="radio"
            name={name}
            value={option.id}
            checked={value === option.id}
            onChange={() => onChange(option.id)}
            disabled={disabled}
            className="sr-only"
          />
          {option.label}
        </label>
      ))}
    </div>
  );
}

export default function DocumentExportActions({
  onPrint,
  onExportPdf,
  onPreview,
  isExporting = false,
  isPrinting = false,
  exportError = null,
  showSave = true,
  actionsDisabled = false,
  className = "",
  paperSize,
  onPaperSizeChange,
}: DocumentExportActionsProps) {
  const showPdf = showSave && onExportPdf
  const showPrint = Boolean(onPrint)
  const showPreview = Boolean(onPreview)
  const showPaperSize =
    paperSize !== undefined && onPaperSizeChange !== undefined
  const busy = isExporting || isPrinting
  const disabled = busy || actionsDisabled

  if (!showPdf && !showPrint && !showPreview && !showPaperSize) return null

  return (
    <div className={`space-y-2 ${className}`}>
      <div className="flex flex-wrap items-center gap-3">
        {showPdf ? (
          <button
            type="button"
            onClick={() => void onExportPdf()}
            disabled={disabled}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-on-surface px-5 py-2.5 text-sm font-medium text-surface transition-colors hover:bg-on-surface/90 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isExporting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <FileDown className="h-4 w-4" />
            )}
            {isExporting ? "Gerando PDF…" : "Salvar PDF"}
          </button>
        ) : null}
        {showPaperSize ? (
          <PaperSizeToggle
            name="documentPaperSize"
            value={paperSize}
            onChange={onPaperSizeChange}
            disabled={disabled}
          />
        ) : null}
        {showPrint ? (
          <button
            type="button"
            onClick={() => void onPrint?.()}
            disabled={disabled}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-outline-variant bg-surface-container-lowest px-5 py-2.5 text-sm font-medium text-on-surface transition-colors hover:bg-surface-container-low disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isPrinting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Printer className="h-4 w-4" />
            )}
            {isPrinting ? "Preparando…" : "Imprimir"}
          </button>
        ) : null}
        {showPreview ? (
          <button
            type="button"
            onClick={onPreview}
            disabled={busy}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-outline-variant bg-surface-container-lowest px-5 py-2.5 text-sm font-medium text-on-surface transition-colors hover:bg-surface-container-low disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Eye className="h-4 w-4" />
            Visualizar ficha
          </button>
        ) : null}
      </div>
      {exportError ? (
        <p className="text-sm text-red-600" role="alert">
          {exportError}
        </p>
      ) : null}
    </div>
  );
}