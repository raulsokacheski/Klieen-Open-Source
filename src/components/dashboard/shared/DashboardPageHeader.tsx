import type { ReactNode } from 'react'

export function DashboardPageHeader({
  avatar,
  title,
  accent,
  meta,
  actions,
}: {
  avatar: ReactNode
  title: ReactNode
  accent?: ReactNode
  meta?: ReactNode
  actions?: ReactNode
}) {
  return (
    <header className="border-b border-outline-variant/30 pb-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 items-start gap-3 sm:gap-4">
          <div className="shrink-0">{avatar}</div>
          <div className="min-w-0 flex-1">
            <h1 className="text-xl font-extrabold tracking-tight text-on-surface sm:text-2xl sm:leading-tight">
              {title}
            </h1>
            {accent && (
              <p className="mt-1 text-sm font-medium leading-snug text-on-surface-variant">
                {accent}
              </p>
            )}
            {meta && (
              <p className="mt-1 text-xs leading-relaxed text-outline">{meta}</p>
            )}
          </div>
        </div>
        {actions && (
          <div className="w-full min-w-0 sm:w-auto lg:shrink-0">
            {actions}
          </div>
        )}
      </div>
    </header>
  )
}

export function DashboardPageHeaderAvatar({
  children,
  tone = 'primary',
  size = 56,
}: {
  children: ReactNode
  tone?: 'primary' | 'neutral'
  size?: 48 | 56 | 64
}) {
  const sizeClass =
    size === 48
      ? 'h-12 w-12 text-base'
      : size === 64
        ? 'h-16 w-16 text-xl'
        : 'h-14 w-14 text-lg'
  const toneClass =
    tone === 'neutral'
      ? 'bg-surface-container-high text-on-surface'
      : 'bg-primary/10 text-primary ring-2 ring-primary/15'
  return (
    <div
      className={`flex items-center justify-center rounded-2xl font-extrabold ${sizeClass} ${toneClass}`}
    >
      {children}
    </div>
  )
}
