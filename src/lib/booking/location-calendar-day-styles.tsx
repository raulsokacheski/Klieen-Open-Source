export type LocationCalendarDayVariant = 'compact' | 'week' | 'month'

export type LocationCalendarDayState =
  | 'past'
  | 'disabled'
  | 'selected-holiday'
  | 'selected'
  | 'selected-unit-closed'
  | 'holiday'
  | 'today-unit-open'
  | 'unit-open'
  | 'unit-closed'

const BASE = 'transition-colors cursor-pointer'

/** Classes do botão do dia (sem layout flex-col do week picker). */
export function locationCalendarDayButtonClass(
  state: LocationCalendarDayState,
  variant: LocationCalendarDayVariant = 'compact',
): string {
  const minH = variant === 'compact' ? 'min-h-[44px] sm:min-h-0 sm:h-9 h-9' : variant === 'month' ? 'h-10' : ''

  switch (state) {
    case 'past':
      return `${BASE} ${minH} cursor-not-allowed opacity-25 text-on-surface`
    case 'disabled':
      return `${BASE} ${minH} cursor-not-allowed border-transparent bg-surface-container-low opacity-30 text-on-surface`
    case 'selected-holiday':
      return `${BASE} border-2 border-amber-500 bg-amber-500 font-bold text-white shadow-md`
    case 'selected':
      return `${BASE} ${minH} border-2 border-primary bg-primary font-bold text-on-primary shadow-md`
    case 'selected-unit-closed':
      return `${BASE} ${minH} border-2 border-dashed border-primary bg-primary/15 font-bold text-primary shadow-sm`
    case 'holiday':
      return variant === 'week'
        ? `${BASE} border-2 border-amber-200 bg-amber-50 font-semibold text-amber-700 hover:border-amber-400`
        : `${BASE} ${minH} bg-amber-50 font-semibold text-amber-800 ring-1 ring-amber-200/80 hover:bg-amber-100`
    case 'today-unit-open':
      return variant === 'week'
        ? `${BASE} border-2 border-primary bg-primary/12 font-bold text-primary shadow-sm ring-2 ring-primary/35`
        : `${BASE} ${minH} border-2 border-primary/45 bg-primary/14 font-bold text-primary ring-2 ring-primary/30`
    case 'unit-open':
      return variant === 'week'
        ? `${BASE} border-2 border-primary/50 bg-primary/12 font-bold text-on-surface shadow-sm hover:border-primary/65 hover:bg-primary/18`
        : `${BASE} ${minH} border-2 border-primary/40 bg-primary/12 font-bold text-on-surface shadow-sm hover:border-primary/55 hover:bg-primary/16`
    case 'unit-closed':
      return variant === 'week'
        ? `${BASE} border-2 border-dashed border-outline-variant/50 bg-surface-container-low/60 text-outline opacity-45 hover:border-primary/30 hover:bg-primary/5 hover:opacity-65`
        : `${BASE} ${minH} border border-dashed border-outline-variant/55 bg-surface-container-low/75 text-outline opacity-45 hover:border-primary/25 hover:bg-primary/5 hover:opacity-60`
    default:
      return BASE
  }
}

/** Indicador visual opcional abaixo do número (dia da unidade). */
export function LocationCalendarUnitOpenDot({
  selected = false,
  holiday = false,
}: {
  selected?: boolean
  holiday?: boolean
}) {
  if (holiday) {
    return (
      <span
        className={`absolute bottom-1 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full ${selected ? 'bg-amber-200' : 'bg-amber-400'}`}
      />
    )
  }
  return (
    <span
      className={`absolute bottom-1 left-1/2 h-1.5 w-1.5 -translate-x-1/2 rounded-full ${selected ? 'bg-on-primary/80' : 'bg-primary/70'}`}
    />
  )
}

export function LocationCalendarDayLegend({ className = '' }: { className?: string }) {
  return (
    <div
      className={`flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] font-medium text-on-surface-variant ${className}`.trim()}
    >
      <span className="inline-flex items-center gap-1.5">
        <span className="inline-block h-3 w-3 rounded-md border-2 border-primary/45 bg-primary/12" />
        Dia da unidade
      </span>
      <span className="inline-flex items-center gap-1.5 opacity-80">
        <span className="inline-block h-3 w-3 rounded-md border border-dashed border-outline-variant/55 bg-surface-container-low opacity-45" />
        Fora da unidade
      </span>
    </div>
  )
}

export function resolveLocationCalendarDayState(input: {
  isPast: boolean
  isSelected: boolean
  isHoliday?: boolean
  isUnitOpen: boolean
  isToday?: boolean
  allowManualOnClosed?: boolean
  hardDisabled?: boolean
}): LocationCalendarDayState {
  const {
    isPast,
    isSelected,
    isHoliday = false,
    isUnitOpen,
    isToday = false,
    allowManualOnClosed = false,
    hardDisabled = false,
  } = input

  if (isPast) return 'past'
  if (hardDisabled || (!isUnitOpen && !allowManualOnClosed && !isHoliday)) return 'disabled'

  if (isSelected && isHoliday) return 'selected-holiday'
  if (isSelected && !isUnitOpen) return 'selected-unit-closed'
  if (isSelected) return 'selected'
  if (isHoliday) return 'holiday'
  if (isToday && isUnitOpen) return 'today-unit-open'
  if (isUnitOpen) return 'unit-open'
  return 'unit-closed'
}
