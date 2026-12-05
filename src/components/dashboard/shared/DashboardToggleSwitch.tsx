'use client'

const SIZE_CLASSES = {
  sm: {
    track: 'h-6 w-11',
    knob: 'h-4 w-4',
    knobOn: 'translate-x-6',
    knobOff: 'translate-x-1',
  },
  md: {
    track: 'h-7 w-14',
    knob: 'h-5 w-5',
    knobOn: 'translate-x-8',
    knobOff: 'translate-x-1',
  },
} as const

export function DashboardToggleSwitch({
  enabled,
  onChange,
  isPending,
  label,
  size = 'md',
}: {
  enabled: boolean
  onChange: () => void
  isPending: boolean
  label: string
  size?: 'sm' | 'md'
}) {
  const s = SIZE_CLASSES[size]

  return (
    <button
      type="button"
      onClick={onChange}
      disabled={isPending}
      aria-checked={enabled}
      role="switch"
      aria-label={label}
      className={[
        'relative inline-flex shrink-0 items-center rounded-full transition-colors touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50',
        s.track,
        isPending ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
        enabled
          ? 'bg-primary shadow-sm'
          : 'bg-primary-fixed/70 ring-2 ring-primary/30 ring-inset dark:bg-primary-container/50 dark:ring-primary-fixed-dim/40',
      ].join(' ')}
    >
      <span
        className={[
          'inline-block transform rounded-full bg-white shadow-sm transition-transform duration-200',
          s.knob,
          enabled ? s.knobOn : s.knobOff,
        ].join(' ')}
      />
    </button>
  )
}
