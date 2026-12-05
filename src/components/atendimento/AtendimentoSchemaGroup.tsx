'use client'

import { useId, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'

type AtendimentoSchemaGroupProps = {
  title: string
  subtitle?: string
  colorDot?: string
  open: boolean
  onToggle: () => void
  children: ReactNode
  /** Resumo curto à direita do header (ex.: status da ficha). */
  trailing?: ReactNode
}

export function AtendimentoSchemaGroup({
  title,
  subtitle,
  colorDot,
  open,
  onToggle,
  children,
  trailing,
}: AtendimentoSchemaGroupProps) {
  const panelId = useId()
  const headerId = useId()

  return (
    <section className="overflow-hidden rounded-2xl border border-outline-variant/40 bg-surface-container-lowest">
      <button
        type="button"
        id={headerId}
        aria-expanded={open}
        aria-controls={panelId}
        onClick={onToggle}
        className="flex w-full cursor-pointer items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-surface-container/60 sm:px-5"
      >
        {colorDot ? (
          <span
            className="h-3 w-3 shrink-0 rounded-full ring-2 ring-white/80"
            style={{ backgroundColor: colorDot }}
            aria-hidden
          />
        ) : null}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-bold tracking-tight text-on-surface sm:text-base">
            {title}
          </span>
          {subtitle ? (
            <span className="mt-0.5 block truncate text-xs text-on-surface-variant">
              {subtitle}
            </span>
          ) : null}
        </span>
        {trailing ? <span className="shrink-0">{trailing}</span> : null}
        <ChevronDown
          className={`h-5 w-5 shrink-0 text-on-surface-variant transition-transform duration-200 ${
            open ? 'rotate-180' : ''
          }`}
          aria-hidden
        />
      </button>

      {open ? (
        <div
          id={panelId}
          role="region"
          aria-labelledby={headerId}
          className="border-t border-outline-variant/25 px-4 py-4 sm:px-5 sm:py-5"
        >
          {children}
        </div>
      ) : null}
    </section>
  )
}
