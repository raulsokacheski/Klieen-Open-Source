'use client'

import { useMemo, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react'

const WEEKDAY_LABELS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'] as const

function todayISO(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function toIsoDate(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

function buildCalendarWeeks(year: number, month: number): Array<Array<{ day: number | null; iso: string | null }>> {
  const firstDay = new Date(year, month, 1).getDay()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const cells: Array<{ day: number | null; iso: string | null }> = []
  for (let i = 0; i < firstDay; i += 1) cells.push({ day: null, iso: null })
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push({ day, iso: toIsoDate(year, month, day) })
  }
  while (cells.length % 7 !== 0) cells.push({ day: null, iso: null })
  const weeks: Array<Array<{ day: number | null; iso: string | null }>> = []
  for (let i = 0; i < cells.length; i += 7) {
    weeks.push(cells.slice(i, i + 7))
  }
  return weeks
}

function formatMonthYear(year: number, month: number): string {
  return new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(
    new Date(year, month, 1),
  )
}

function formatDisplayDate(iso: string): string {
  return new Date(`${iso}T12:00:00`).toLocaleDateString('pt-BR', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

type Props = {
  value: string[]
  onChange: (dates: string[]) => void
  minDate?: string
}

export function MultiDatePicker({ value, onChange, minDate }: Props) {
  const min = minDate ?? todayISO()
  const selectedSet = useMemo(() => new Set(value), [value])

  const initial = useMemo(() => {
    const anchor = value[0] ?? min
    const [y, m] = anchor.split('-').map(Number)
    return { year: y, month: m - 1 }
  }, [])

  const [year, setYear] = useState(initial.year)
  const [month, setMonth] = useState(initial.month)

  const weeks = useMemo(() => buildCalendarWeeks(year, month), [year, month])
  const today = todayISO()

  function shiftMonth(delta: number) {
    const next = new Date(year, month + delta, 1)
    setYear(next.getFullYear())
    setMonth(next.getMonth())
  }

  function mergeDates(add: string[]) {
    onChange([...new Set([...value, ...add])].sort())
  }

  function toggleDate(iso: string) {
    if (iso < min) return
    if (selectedSet.has(iso)) {
      onChange(value.filter(d => d !== iso))
    } else {
      mergeDates([iso])
    }
  }

  function toggleWeek(weekDates: string[]) {
    if (weekDates.length === 0) return
    const allSelected = weekDates.every(d => selectedSet.has(d))
    if (allSelected) {
      onChange(value.filter(d => !weekDates.includes(d)))
    } else {
      mergeDates(weekDates)
    }
  }

  function removeDate(iso: string) {
    onChange(value.filter(d => d !== iso))
  }

  const sortedSelected = useMemo(() => [...value].sort(), [value])

  return (
    <div className="rounded-2xl border border-outline-variant/35 bg-surface-container-lowest p-4 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => shiftMonth(-1)}
          className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-outline-variant/30 text-on-surface-variant hover:bg-surface-container-high"
          aria-label="Mês anterior"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span className="text-sm font-bold capitalize text-on-surface">{formatMonthYear(year, month)}</span>
        <button
          type="button"
          onClick={() => shiftMonth(1)}
          className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-outline-variant/30 text-on-surface-variant hover:bg-surface-container-high"
          aria-label="Próximo mês"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      <div className="grid grid-cols-[2rem_repeat(7,1fr)] gap-1">
        <span />
        {WEEKDAY_LABELS.map(label => (
          <span
            key={label}
            className="text-center text-[10px] font-semibold uppercase tracking-wide text-on-surface-variant/60"
          >
            {label}
          </span>
        ))}

        {weeks.map((week, weekIdx) => {
          const selectable = week
            .map(c => c.iso)
            .filter((iso): iso is string => Boolean(iso && iso >= min))
          const allSelected = selectable.length > 0 && selectable.every(d => selectedSet.has(d))
          const someSelected = selectable.some(d => selectedSet.has(d))

          return (
            <div key={`week-${weekIdx}`} className="contents">
              <button
                type="button"
                disabled={selectable.length === 0}
                onClick={() => toggleWeek(selectable)}
                title="Selecionar semana inteira"
                className={[
                  'h-9 rounded-lg text-[9px] font-bold uppercase tracking-wide cursor-pointer transition-colors',
                  selectable.length === 0 ? 'cursor-not-allowed opacity-30' : '',
                  allSelected
                    ? 'bg-primary/15 text-primary'
                    : someSelected
                      ? 'bg-primary/8 text-primary/80'
                      : 'text-outline hover:bg-surface-container-high',
                ].join(' ')}
              >
                Sem
              </button>
              {week.map((cell, cellIdx) => {
                if (!cell.day || !cell.iso) {
                  return <span key={`empty-${weekIdx}-${cellIdx}`} className="h-9 w-full" />
                }
                const iso = cell.iso
                const isPast = iso < min
                const isSelected = selectedSet.has(iso)
                const isToday = iso === today

                return (
                  <button
                    key={iso}
                    type="button"
                    disabled={isPast}
                    onClick={() => toggleDate(iso)}
                    className={[
                      'h-9 w-full rounded-xl text-xs font-semibold tabular-nums transition-colors',
                      isPast ? 'cursor-not-allowed text-outline/40' : 'cursor-pointer',
                      isSelected
                        ? 'bg-primary text-on-primary shadow-sm'
                        : isToday
                          ? 'border border-primary/40 text-primary hover:bg-primary/10'
                          : 'text-on-surface hover:bg-surface-container-high',
                    ].join(' ')}
                  >
                    {cell.day}
                  </button>
                )
              })}
            </div>
          )
        })}
      </div>

      <div className="space-y-2">
        <p className="text-[10px] font-bold uppercase tracking-wide text-on-surface-variant flex items-center gap-1.5">
          <CalendarDays className="h-3.5 w-3.5 text-primary" aria-hidden />
          Datas selecionadas ({sortedSelected.length})
        </p>
        <p className="text-[11px] text-on-surface-variant leading-snug">
          Toque nos dias ou em <span className="font-semibold text-on-surface">Sem</span> para marcar a semana
          inteira. Você pode selecionar várias semanas.
        </p>
        {sortedSelected.length === 0 ? (
          <p className="text-xs text-on-surface-variant rounded-xl border border-dashed border-outline-variant/35 px-3 py-4 text-center">
            Nenhuma data selecionada.
          </p>
        ) : (
          <ul className="flex flex-wrap gap-2">
            {sortedSelected.map(iso => (
              <li key={iso}>
                <button
                  type="button"
                  onClick={() => removeDate(iso)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-primary/25 bg-primary/10 px-2.5 py-1.5 text-xs font-semibold text-primary hover:bg-primary/15"
                >
                  <span>{formatDisplayDate(iso)}</span>
                  <X className="h-3.5 w-3.5 shrink-0 opacity-70" aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
