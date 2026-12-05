import type { LucideIcon } from 'lucide-react'

export type AdminFilterChip = {
  value: string
  label: string
  count?: string | number
  icon?: LucideIcon
  href: string
}

type Props = {
  title?: string
  chips: AdminFilterChip[]
  activeValue: string
  totalLabel?: string
}

export function AdminFilterChips({ title, chips, activeValue, totalLabel }: Props) {
  return (
    <section
      className="rounded-3xl border border-outline-variant/25 bg-surface-container-low/90 p-4 shadow-sm dark:bg-surface-container/90 sm:p-5"
      aria-label={title ?? 'Filtros'}
    >
      {(title || totalLabel) && (
        <div className="mb-3 flex items-center justify-between gap-2">
          {title ? (
            <h2 className="text-[11px] font-bold uppercase tracking-[0.18em] text-outline">{title}</h2>
          ) : (
            <span />
          )}
          {totalLabel ? (
            <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
              {totalLabel}
            </span>
          ) : null}
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        {chips.map(({ value, label, count, icon: Icon, href }) => {
          const active = activeValue === value
          return (
            <a
              key={value}
              href={href}
              className={[
                'group flex min-w-0 cursor-pointer items-center gap-2 rounded-2xl border px-3 py-2.5 text-xs font-semibold transition-all active:scale-[0.98]',
                active
                  ? 'border-primary/40 bg-primary text-on-primary shadow-md shadow-primary/20 ring-2 ring-primary/25'
                  : 'border-outline-variant/30 bg-surface-container-high/80 text-on-surface-variant hover:border-primary/25 hover:bg-surface-container-highest hover:text-on-surface dark:bg-surface-container-high/50',
              ].join(' ')}
            >
              {Icon ? <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden /> : null}
              <span className="truncate">{label}</span>
              {count !== undefined ? (
                <span
                  className={[
                    'tabular-nums rounded-lg px-1.5 py-0.5 text-[10px] font-bold',
                    active
                      ? 'bg-white/20 text-on-primary'
                      : 'bg-outline/10 text-outline group-hover:text-on-surface-variant',
                  ].join(' ')}
                >
                  {count}
                </span>
              ) : null}
            </a>
          )
        })}
      </div>
    </section>
  )
}

export function AdminNewBadge() {
  return (
    <span className="inline-flex items-center rounded-full bg-secondary/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-secondary">
      Novo
    </span>
  )
}
