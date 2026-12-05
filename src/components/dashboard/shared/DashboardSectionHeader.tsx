import type { ReactNode } from 'react'

export function DashboardSectionHeader({
  kicker,
  title,
  sub,
  icon,
  action,
  className = '',
}: {
  kicker?: string
  title: string
  sub?: string
  icon?: ReactNode
  action?: ReactNode
  className?: string
}) {
  return (
    <div
      className={`mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between ${className}`}
    >
      <div className="min-w-0 flex-1">
        {kicker && (
          <p className="mb-1 text-[10px] font-bold uppercase tracking-widest text-outline">
            {kicker}
          </p>
        )}
        <div className="flex min-w-0 items-start gap-2">
          {icon && <span className="mt-0.5 shrink-0 text-primary">{icon}</span>}
          <h2 className="text-base font-bold leading-snug tracking-tight text-on-surface">
            {title}
          </h2>
        </div>
        {sub && (
          <p className="mt-1 text-xs leading-relaxed text-on-surface-variant">{sub}</p>
        )}
      </div>
      {action && <div className="shrink-0 self-start sm:self-center">{action}</div>}
    </div>
  )
}
