'use client'

import type { ReactNode } from 'react'
import { CheckCircle2 } from 'lucide-react'
import { DashboardToggleSwitch } from './DashboardToggleSwitch'

export function DashboardToggleRow({
  icon,
  title,
  description,
  enabled,
  onChange,
  isPending,
  saved,
  switchLabel,
  switchSize = 'md',
  disabled = false,
  className = '',
  trailing,
}: {
  icon?: ReactNode
  title: string
  description?: ReactNode
  enabled: boolean
  onChange: () => void
  isPending: boolean
  saved?: boolean
  switchLabel: string
  switchSize?: 'sm' | 'md'
  disabled?: boolean
  className?: string
  trailing?: ReactNode
}) {
  const effectivePending = isPending || disabled

  return (
    <div
      className={[
        'flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between',
        disabled ? 'opacity-50' : '',
        className,
      ].join(' ')}
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
        {icon ? (
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary-fixed/50 text-primary dark:bg-primary-container/40 dark:text-primary-fixed">
            {icon}
          </span>
        ) : null}
        <div className="min-w-0">
          <p className="text-sm font-semibold leading-tight text-on-surface">{title}</p>
          {description ? (
            <p className="mt-0.5 text-xs leading-relaxed text-on-surface-variant">{description}</p>
          ) : null}
        </div>
      </div>

      <div className="flex w-full shrink-0 items-center justify-end gap-2 sm:w-auto">
        {trailing}
        {effectivePending && isPending ? (
          <span
            className="inline-block h-3.5 w-3.5 animate-spin rounded-full border-2 border-primary/30 border-t-primary"
            aria-hidden
          />
        ) : saved ? (
          <CheckCircle2 className="h-3.5 w-3.5 text-primary" aria-hidden />
        ) : (
          <span
            className={[
              'text-[10px] font-bold transition-colors',
              enabled ? 'text-primary' : 'text-primary/55 dark:text-primary-fixed-dim',
            ].join(' ')}
          >
            {enabled ? 'Ativo' : 'Inativo'}
          </span>
        )}
        <DashboardToggleSwitch
          enabled={enabled}
          onChange={onChange}
          isPending={effectivePending}
          label={switchLabel}
          size={switchSize}
        />
      </div>
    </div>
  )
}
