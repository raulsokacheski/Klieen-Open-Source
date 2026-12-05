'use client'

import { ChevronLeft, ChevronRight } from 'lucide-react'

type MobileModulePagerProps = {
  onPrev?: () => void
  onNext?: () => void
  prevLabel?: string
  nextLabel?: string
}

/** Voltar/Avançar no rodapé do módulo — só mobile (`lg:hidden`). */
export function MobileModulePager({
  onPrev,
  onNext,
  prevLabel,
  nextLabel,
}: MobileModulePagerProps) {
  if (!onPrev && !onNext) return null

  return (
    <div className="mt-4 flex gap-2 border-t border-outline-variant/40 pt-3 pb-1 lg:hidden">
      <button
        type="button"
        onClick={onPrev}
        disabled={!onPrev}
        className="inline-flex h-12 min-w-0 flex-1 cursor-pointer items-center justify-center gap-1 rounded-xl border border-outline-variant/50 bg-surface-container-lowest px-2 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-container disabled:cursor-not-allowed disabled:opacity-35"
      >
        <ChevronLeft className="h-4 w-4 shrink-0" aria-hidden />
        <span className="truncate">{prevLabel ? `Voltar · ${prevLabel}` : 'Voltar'}</span>
      </button>
      <button
        type="button"
        onClick={onNext}
        disabled={!onNext}
        className="inline-flex h-12 min-w-0 flex-1 cursor-pointer items-center justify-center gap-1 rounded-xl bg-primary px-2 text-sm font-semibold text-on-primary shadow-sm transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-35"
      >
        <span className="truncate">{nextLabel ? `Avançar · ${nextLabel}` : 'Avançar'}</span>
        <ChevronRight className="h-4 w-4 shrink-0" aria-hidden />
      </button>
    </div>
  )
}
