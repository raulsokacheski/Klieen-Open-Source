'use client'

import { ArrowLeft } from 'lucide-react'
import type { ReactNode } from 'react'

type ClinicalDocumentChromeProps = {
  title: string
  onBack: () => void
  statusLabel?: string | null
  actions?: ReactNode
}

export function ClinicalAddendumButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Corrigir (adendo)"
      className="inline-flex h-8 cursor-pointer items-center rounded-lg border border-amber-300/80 bg-amber-50 px-2.5 text-xs font-semibold text-amber-950 transition-colors hover:bg-amber-100"
    >
      Corrigir<span className="hidden sm:inline"> (adendo)</span>
    </button>
  )
}

/** Faixa única: voltar + título + status + ações (export / adendo). */
export function ClinicalDocumentChrome({
  title,
  onBack,
  statusLabel,
  actions,
}: ClinicalDocumentChromeProps) {
  return (
    <div className="sticky top-0 z-30 -mx-1 border-b border-outline-variant/30 bg-surface/95 px-2 py-2 backdrop-blur-md supports-[backdrop-filter]:bg-surface/80 sm:px-3">
      <div className="flex items-center gap-2 sm:gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-lg px-1.5 text-sm font-semibold text-primary hover:bg-primary/10 sm:px-2"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden />
          <span className="hidden sm:inline">Voltar</span>
        </button>
        <span className="h-4 w-px shrink-0 bg-outline-variant/50" aria-hidden />
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <p className="truncate text-sm font-semibold text-on-surface">{title}</p>
          {statusLabel ? (
            <span className="shrink-0 rounded-full bg-surface-container-high px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-on-surface-variant">
              {statusLabel}
            </span>
          ) : null}
        </div>
        {actions ? (
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">{actions}</div>
        ) : null}
      </div>
    </div>
  )
}
