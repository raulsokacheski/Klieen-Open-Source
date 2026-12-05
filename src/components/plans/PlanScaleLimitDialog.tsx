'use client'

import Link from 'next/link'
import { ArrowRight, Lock, X } from 'lucide-react'
import { buildPlanUpgradeHref } from '@/lib/plans/plan-marketing'

type Props = {
  open: boolean
  onClose: () => void
  title: string
  message: string
  motivo?: string
}

export function PlanScaleLimitDialog({ open, onClose, title, message, motivo = 'scale' }: Props) {
  if (!open) return null

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="plan-scale-limit-title"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-inverse-surface/50 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-outline-variant/40 bg-surface-container-lowest shadow-xl dark:bg-surface-container-lowest">
        <div className="flex items-start gap-3 border-b border-outline-variant/20 p-5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-700 dark:text-amber-300">
            <Lock className="h-5 w-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1 pt-0.5">
            <h2 id="plan-scale-limit-title" className="text-base font-bold text-on-surface">
              {title}
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-on-surface-variant">{message}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg p-1 text-on-surface-variant hover:bg-surface-container-high"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex flex-col-reverse gap-2 p-4 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-xl px-4 py-2.5 text-sm font-semibold text-on-surface-variant hover:bg-surface-container-high"
          >
            Fechar
          </button>
          <Link
            href={buildPlanUpgradeHref(motivo)}
            className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-on-primary hover:opacity-95"
          >
            Ver planos
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </div>
  )
}
