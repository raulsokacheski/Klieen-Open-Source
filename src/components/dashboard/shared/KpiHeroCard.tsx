import type { ElementType, ReactNode } from 'react'

export type KpiHeroMicroItem = {
  label: string
  value: string | number
  tone?: 'default' | 'primary' | 'success' | 'warning' | 'danger'
}

const TONE_DOT: Record<NonNullable<KpiHeroMicroItem['tone']>, string> = {
  default: 'bg-outline',
  primary: 'bg-primary',
  success: 'bg-secondary',
  warning: 'bg-tertiary',
  danger: 'bg-error',
}

export function KpiHeroCard({
  kicker,
  label,
  value,
  sub,
  icon: Icon,
  microItems,
  footer,
}: {
  kicker?: string
  label: string
  value: string | number
  sub?: string
  icon?: ElementType
  microItems?: KpiHeroMicroItem[]
  footer?: ReactNode
}) {
  return (
    <section className="relative flex h-full min-w-0 flex-col gap-4 overflow-hidden rounded-3xl bg-surface-container-lowest p-4 shadow-ambient sm:p-6">
      <div className="pointer-events-none absolute -right-12 -top-12 h-40 w-40 rounded-full bg-primary/5 blur-2xl" />

      <div className="relative flex items-start justify-between gap-3">
        <div className="min-w-0">
          {kicker && (
            <p className="mb-1 text-[10px] font-bold uppercase tracking-widest text-outline">
              {kicker}
            </p>
          )}
          <p className="text-sm font-semibold text-on-surface-variant">{label}</p>
        </div>
        {Icon && (
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-primary/10">
            <Icon className="h-5 w-5 text-primary" />
          </div>
        )}
      </div>

      <div className="relative">
        <p className="text-4xl font-extrabold tabular-nums tracking-tight text-on-surface sm:text-5xl">
          {value}
        </p>
        {sub && (
          <p className="mt-1 text-xs text-on-surface-variant">{sub}</p>
        )}
      </div>

      {microItems && microItems.length > 0 && (
        <div className="relative grid grid-cols-2 gap-2 border-t border-outline-variant/30 pt-4 sm:grid-cols-3 sm:gap-3">
          {microItems.map((item) => (
            <div key={item.label} className="min-w-0">
              <div className="mb-1 flex items-center gap-1.5">
                <span
                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                    TONE_DOT[item.tone ?? 'default']
                  }`}
                />
                <span className="truncate text-[10px] font-medium uppercase tracking-wide text-on-surface-variant">
                  {item.label}
                </span>
              </div>
              <p className="text-lg font-bold tabular-nums text-on-surface">
                {item.value}
              </p>
            </div>
          ))}
        </div>
      )}

      {footer && <div className="relative">{footer}</div>}
    </section>
  )
}
