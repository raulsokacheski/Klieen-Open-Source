import type { ReactNode } from 'react'

export function ReportsSection({
  id,
  title,
  hint,
  children,
}: {
  id: string
  title: string
  hint?: string
  children: ReactNode
}) {
  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-col gap-4">
      <header className="px-1">
        <h2 id={id} className="text-sm font-bold tracking-tight text-on-surface">
          {title}
        </h2>
        {hint ? <p className="mt-1 max-w-3xl text-xs leading-relaxed text-on-surface-variant">{hint}</p> : null}
      </header>
      {children}
    </section>
  )
}
