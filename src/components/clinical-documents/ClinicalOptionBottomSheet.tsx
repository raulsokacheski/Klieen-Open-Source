"use client";

import { X } from "lucide-react";
import { useEffect, useId, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

type ClinicalOptionBottomSheetProps = {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
  /** Conteúdo abaixo da lista (ex.: voltar). */
  footer?: ReactNode
  /**
   * Se true, o sheet também aparece em tablet/desktop (centralizado).
   * Padrão: só mobile (`md:hidden`), para campos que usam chips no desktop.
   */
  allBreakpoints?: boolean
}

/** Bottom sheet de escolha — mobile (portal); opcional em todos os breakpoints. */
export function ClinicalOptionBottomSheet({
  open,
  title,
  onClose,
  children,
  footer,
  allBreakpoints = false,
}: ClinicalOptionBottomSheetProps) {
  const sheetId = useId()
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [open])

  if (!mounted || !open) return null

  return createPortal(
    <div
      className={`fixed inset-0 z-[200] flex items-end justify-center ${
        allBreakpoints ? 'sm:items-center' : 'md:hidden'
      }`}
    >
      <button
        type="button"
        className="absolute inset-0 cursor-default bg-inverse-surface/50 backdrop-blur-[2px]"
        aria-label="Fechar"
        onClick={onClose}
      />
      <div
        id={sheetId}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`relative z-10 flex w-full max-w-md flex-col rounded-t-3xl border border-outline-variant/40 bg-surface-container-lowest uppercase shadow-xl pb-[max(1rem,env(safe-area-inset-bottom))] ${
          allBreakpoints ? 'sm:rounded-3xl' : ''
        }`}
      >
        <div
          className={`flex flex-col items-center pt-2 ${allBreakpoints ? 'sm:hidden' : ''}`}
          aria-hidden
        >
          <span className="h-1 w-10 rounded-full bg-outline-variant/70" />
        </div>
        <div className="flex items-center justify-between gap-3 px-4 pb-2 pt-3">
          <h2 className="text-base font-bold text-on-surface">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-xl text-on-surface-variant hover:bg-surface-container"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="max-h-[min(60dvh,24rem)] overflow-y-auto overscroll-contain px-3 pb-3">
          {children}
        </div>
        {footer ? (
          <div className="border-t border-outline-variant/30 px-4 py-3">{footer}</div>
        ) : null}
      </div>
    </div>,
    document.body,
  )
}

export function clinicalSheetOptionClass(selected: boolean) {
  return `flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-3.5 text-left text-sm font-medium transition-colors ${
    selected
      ? "bg-primary/10 text-primary"
      : "text-on-surface hover:bg-surface-container"
  }`;
}
