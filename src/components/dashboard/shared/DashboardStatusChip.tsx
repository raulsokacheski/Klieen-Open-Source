import type { LucideIcon } from 'lucide-react'

export type DashboardStatusChipTone = 'success' | 'warning' | 'neutral' | 'danger'

/** Paleta KLIEEN: primary-fixed (azul claro) + primary (teal) — cor como informação. */
const TONE_CLASSES: Record<
  DashboardStatusChipTone,
  { wrapper: string; dot: string }
> = {
  success: {
    wrapper:
      'border-primary bg-primary text-on-primary shadow-sm dark:border-primary-fixed-dim dark:bg-primary-container',
    dot: 'bg-on-primary dark:bg-primary-fixed',
  },
  warning: {
    wrapper:
      'border-primary/40 border-dashed bg-primary-fixed/50 text-primary dark:border-primary-fixed-dim/50 dark:bg-primary-container/35 dark:text-primary-fixed',
    dot: 'border-2 border-primary bg-primary-fixed/80 dark:border-primary-fixed dark:bg-primary-container',
  },
  neutral: {
    wrapper:
      'border-primary/30 bg-primary-fixed/60 text-primary dark:border-primary-fixed-dim/35 dark:bg-primary-container/30 dark:text-primary-fixed',
    dot: 'bg-primary/75 dark:bg-primary-fixed',
  },
  danger: {
    wrapper:
      'border-error/35 bg-error/10 text-error dark:border-error/40 dark:bg-error/15',
    dot: 'bg-error',
  },
}

export function DashboardStatusChip({
  tone,
  label,
  icon: Icon,
  pulse = false,
  className = '',
  'aria-label': ariaLabel,
}: {
  tone: DashboardStatusChipTone
  label: string
  icon?: LucideIcon
  pulse?: boolean
  className?: string
  'aria-label'?: string
}) {
  const styles = TONE_CLASSES[tone]

  return (
    <span
      className={[
        'inline-flex max-w-full items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-[11px] font-semibold leading-none',
        styles.wrapper,
        className,
      ].join(' ')}
      aria-label={ariaLabel ?? label}
    >
      {Icon ? (
        <Icon className="h-3 w-3 shrink-0" aria-hidden />
      ) : (
        <span
          className={[
            'h-2 w-2 shrink-0 rounded-full',
            styles.dot,
            pulse && tone === 'warning' ? 'motion-safe:animate-pulse' : '',
          ].join(' ')}
          aria-hidden
        />
      )}
      <span className="truncate">{label}</span>
    </span>
  )
}
