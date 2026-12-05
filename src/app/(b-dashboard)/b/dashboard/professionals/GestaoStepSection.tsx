import type { ReactNode } from 'react'

type Props = {
  step: number
  title: string
  description?: string
  children: ReactNode
  /** Destaque visual (ex.: gestão assistida). */
  highlight?: boolean
}

export function GestaoStepSection({ step, title, description, children, highlight = false }: Props) {
  return (
    <section
      className={
        highlight
          ? 'rounded-2xl border border-primary/25 bg-primary/[0.03] p-4 sm:p-5'
          : 'rounded-2xl border border-outline-variant/30 bg-surface-container-lowest p-4 sm:p-5'
      }
    >
      <div className="mb-4 flex items-start gap-3">
        <span
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-extrabold tabular-nums ${
            highlight
              ? 'bg-primary text-on-primary'
              : 'bg-surface-container-high text-on-surface-variant'
          }`}
          aria-hidden
        >
          {step}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-bold text-on-surface sm:text-lg">{title}</h2>
          {description ? (
            <p className="mt-1 text-xs leading-relaxed text-on-surface-variant sm:text-sm">{description}</p>
          ) : null}
        </div>
      </div>
      {children}
    </section>
  )
}
