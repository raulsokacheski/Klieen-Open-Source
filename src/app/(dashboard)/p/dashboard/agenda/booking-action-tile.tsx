'use client'

import type { LucideIcon } from 'lucide-react'
import { Loader2 } from 'lucide-react'

export type BookingActionTileTone =
  | 'default'
  | 'accent'
  | 'success'
  | 'payment'
  | 'schedule'
  | 'create'
  | 'info'
  | 'warning'
  | 'muted'
  | 'danger'

type ToneStyles = {
  button: string
  icon: string
  label: string
}

const TONE_STYLES: Record<BookingActionTileTone, ToneStyles> = {
  default: {
    button:
      'hover:bg-surface-container-low lg:border-outline-variant/50 lg:bg-surface-container-lowest lg:hover:border-outline-variant lg:hover:bg-surface-container-low',
    icon: 'text-primary lg:bg-surface-container-high lg:text-on-surface-variant lg:group-hover:bg-primary-container lg:group-hover:text-on-primary',
    label: 'text-on-surface',
  },
  accent: {
    button:
      'hover:bg-primary-fixed/40 lg:border-primary/25 lg:bg-primary-fixed/35 lg:hover:border-primary/40 lg:hover:bg-primary-fixed/55',
    icon: 'text-primary lg:bg-primary lg:text-on-primary',
    label: 'text-primary lg:text-on-surface',
  },
  success: {
    button:
      'hover:bg-emerald-50 lg:border-emerald-500/30 lg:bg-emerald-50 lg:hover:border-emerald-500/50 lg:hover:bg-emerald-100/80 dark:hover:bg-emerald-950/40 dark:lg:bg-emerald-950/30 dark:lg:hover:bg-emerald-950/50',
    icon: 'text-emerald-600 lg:bg-emerald-600 lg:text-white dark:text-emerald-400 dark:lg:bg-emerald-500',
    label: 'text-emerald-800 dark:text-emerald-200 lg:text-on-surface dark:lg:text-on-surface',
  },
  payment: {
    button:
      'hover:bg-amber-50 lg:border-amber-500/30 lg:bg-amber-50 lg:hover:border-amber-500/50 lg:hover:bg-amber-100/80 dark:hover:bg-amber-950/40 dark:lg:bg-amber-950/30 dark:lg:hover:bg-amber-950/50',
    icon: 'text-amber-700 lg:bg-amber-600 lg:text-white dark:text-amber-400 dark:lg:bg-amber-500',
    label: 'text-amber-900 dark:text-amber-100 lg:text-on-surface dark:lg:text-on-surface',
  },
  schedule: {
    button:
      'hover:bg-sky-50 lg:border-sky-500/30 lg:bg-sky-50 lg:hover:border-sky-500/50 lg:hover:bg-sky-100/80 dark:hover:bg-sky-950/40 dark:lg:bg-sky-950/30 dark:lg:hover:bg-sky-950/50',
    icon: 'text-sky-600 lg:bg-sky-600 lg:text-white dark:text-sky-400 dark:lg:bg-sky-500',
    label: 'text-sky-900 dark:text-sky-100 lg:text-on-surface dark:lg:text-on-surface',
  },
  create: {
    button:
      'hover:bg-secondary-container/50 lg:border-secondary/30 lg:bg-secondary-container/60 lg:hover:border-secondary/45 lg:hover:bg-secondary-container',
    icon: 'text-secondary lg:bg-secondary lg:text-on-secondary',
    label: 'text-secondary lg:text-on-surface',
  },
  info: {
    button:
      'hover:bg-violet-50 lg:border-violet-500/30 lg:bg-violet-50 lg:hover:border-violet-500/50 lg:hover:bg-violet-100/80 dark:hover:bg-violet-950/40 dark:lg:bg-violet-950/30 dark:lg:hover:bg-violet-950/50',
    icon: 'text-violet-600 lg:bg-violet-600 lg:text-white dark:text-violet-400 dark:lg:bg-violet-500',
    label: 'text-violet-900 dark:text-violet-100 lg:text-on-surface dark:lg:text-on-surface',
  },
  warning: {
    button:
      'hover:bg-orange-50 lg:border-orange-500/30 lg:bg-orange-50 lg:hover:border-orange-500/50 lg:hover:bg-orange-100/80 dark:hover:bg-orange-950/40 dark:lg:bg-orange-950/30 dark:lg:hover:bg-orange-950/50',
    icon: 'text-orange-600 lg:bg-orange-500 lg:text-white dark:text-orange-400 dark:lg:bg-orange-500',
    label: 'text-orange-900 dark:text-orange-100 lg:text-on-surface dark:lg:text-on-surface',
  },
  muted: {
    button:
      'hover:bg-surface-container-low lg:border-outline-variant/50 lg:bg-surface-container lg:hover:border-outline lg:hover:bg-surface-container-high',
    icon: 'text-outline lg:bg-outline-variant lg:text-on-surface-variant lg:group-hover:bg-outline lg:group-hover:text-on-primary',
    label: 'text-on-surface-variant',
  },
  danger: {
    button:
      'hover:border-error-container/70 hover:bg-error-container/20 lg:border-error/30 lg:bg-error-container/70 lg:hover:border-error/50 lg:hover:bg-error-container',
    icon: 'text-error lg:bg-error lg:text-on-error',
    label: 'text-error',
  },
}

export function BookingActionTile({
  icon: Icon,
  label,
  onClick,
  disabled,
  pending,
  tone = 'default',
}: {
  icon: LucideIcon
  label: string
  onClick: () => void
  disabled?: boolean
  pending?: boolean
  tone?: BookingActionTileTone
}) {
  const styles = TONE_STYLES[tone]

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || pending}
      className={[
        'group flex min-h-11 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-outline-variant/60 bg-surface p-3 text-center transition-colors',
        'disabled:cursor-not-allowed disabled:opacity-50',
        'lg:min-h-0 lg:flex-row lg:items-center lg:justify-start lg:gap-2.5 lg:rounded-xl lg:px-3 lg:py-2.5 lg:text-left lg:shadow-sm',
        styles.button,
      ].join(' ')}
    >
      <span className={`inline-flex shrink-0 rounded-full p-0 transition-colors lg:p-1.5 ${styles.icon}`}>
        {pending ? (
          <Loader2 className="h-6 w-6 animate-spin lg:h-4 lg:w-4" aria-hidden />
        ) : (
          <Icon className="h-6 w-6 lg:h-4 lg:w-4" aria-hidden />
        )}
      </span>
      <span
        className={[
          'text-[11px] font-medium leading-tight lg:text-[13px] lg:font-semibold lg:leading-4',
          styles.label,
        ].join(' ')}
      >
        {label}
      </span>
    </button>
  )
}
