import type { ElementType } from 'react'

export type KpiCompactTone = 'primary' | 'secondary' | 'tertiary' | 'error' | 'neutral'

const TONE_ICON: Record<KpiCompactTone, string> = {
  primary: 'bg-primary/10 text-primary',
  secondary: 'bg-secondary/15 text-secondary',
  tertiary: 'bg-tertiary/15 text-tertiary',
  error: 'bg-error/10 text-error',
  neutral: 'bg-surface-container-high text-on-surface-variant',
}

export function KpiCompactCard({
  label,
  value,
  sub,
  icon: Icon,
  tone = 'primary',
}: {
  label: string
  value: string | number
  sub?: string
  icon?: ElementType
  tone?: KpiCompactTone
}) {
  return (
    <div className="flex h-full flex-col justify-between gap-3 rounded-2xl bg-surface-container-low p-4 sm:p-5">
      <div className="flex items-start justify-between gap-2">
        <span className="min-w-0 flex-1 text-[10px] font-bold uppercase leading-tight tracking-wide text-on-surface-variant">
          {label}
        </span>
        {Icon && (
          <div
            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${TONE_ICON[tone]}`}
          >
            <Icon className="h-4 w-4" />
          </div>
        )}
      </div>
      <div>
        <p className="text-2xl font-extrabold tabular-nums tracking-tight text-on-surface sm:text-[28px]">
          {value}
        </p>
        {sub && (
          <p className="mt-1 text-[10px] leading-snug text-outline sm:text-[11px]">{sub}</p>
        )}
      </div>
    </div>
  )
}
