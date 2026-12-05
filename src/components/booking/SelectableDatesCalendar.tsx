'use client'

import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { formatCampaignDateOptionLabel, todayIsoLocal } from '@/lib/booking/selectable-booking-days'

const WEEKDAY_LABELS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'] as const

function toIsoDate(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

function parseYearMonth(iso: string): { year: number; month: number } {
  const [y, m] = iso.split('-').map(Number)
  return { year: y, month: m - 1 }
}

function monthIndex(year: number, month: number): number {
  return year * 12 + month
}

function buildCalendarCells(
  year: number,
  month: number,
): Array<{ day: number | null; iso: string | null }> {
  const firstDay = new Date(year, month, 1).getDay()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const cells: Array<{ day: number | null; iso: string | null }> = []
  for (let i = 0; i < firstDay; i += 1) cells.push({ day: null, iso: null })
  for (let day = 1; day <= daysInMonth; day += 1) {
    cells.push({ day, iso: toIsoDate(year, month, day) })
  }
  while (cells.length % 7 !== 0) cells.push({ day: null, iso: null })
  return cells
}

function formatMonthYear(year: number, month: number): string {
  return new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(
    new Date(year, month, 1),
  )
}

type Props = {
  availableDates: string[]
  value: string
  onChange: (value: string) => void
  disabled?: boolean
  id?: string
  describedBy?: string
  /** Oculta rodapé — uso dentro de popover com ações externas */
  hideFooter?: boolean
}

export function SelectableDatesCalendar({
  availableDates,
  value,
  onChange,
  disabled = false,
  id,
  describedBy,
  hideFooter = false,
}: Props) {
  const allowedSet = useMemo(() => new Set(availableDates), [availableDates])
  const today = todayIsoLocal()

  const bounds = useMemo(() => {
    if (availableDates.length === 0) return null
    return {
      min: parseYearMonth(availableDates[0]!),
      max: parseYearMonth(availableDates[availableDates.length - 1]!),
    }
  }, [availableDates])

  const anchorIso = value || availableDates[0] || today
  const anchor = parseYearMonth(anchorIso)

  const [year, setYear] = useState(anchor.year)
  const [month, setMonth] = useState(anchor.month)

  useEffect(() => {
    const next = parseYearMonth(value || availableDates[0] || today)
    setYear(next.year)
    setMonth(next.month)
  }, [value, availableDates, today])

  const cells = useMemo(() => buildCalendarCells(year, month), [year, month])
  const currentIndex = monthIndex(year, month)
  const canGoPrev = bounds ? currentIndex > monthIndex(bounds.min.year, bounds.min.month) : false
  const canGoNext = bounds ? currentIndex < monthIndex(bounds.max.year, bounds.max.month) : false

  function shiftMonth(delta: number) {
    const next = new Date(year, month + delta, 1)
    setYear(next.getFullYear())
    setMonth(next.getMonth())
  }

  if (disabled || availableDates.length === 0) {
    return (
      <div
        id={hideFooter ? undefined : id}
        aria-describedby={hideFooter ? undefined : describedBy}
        className="max-w-[17.5rem] rounded-xl border border-dashed border-outline-variant/40 bg-surface-container-low/50 px-3 py-6 text-center text-xs text-on-surface-variant"
      >
        {disabled ? 'Selecione um profissional para ver as datas disponíveis.' : 'Nenhuma data disponível.'}
      </div>
    )
  }

  return (
    <div
      id={hideFooter ? undefined : id}
      aria-describedby={hideFooter ? undefined : describedBy}
      className="w-full max-w-[17.5rem] rounded-xl border border-outline-variant/50 bg-surface-container-high p-3"
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => shiftMonth(-1)}
          disabled={!canGoPrev}
          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-outline-variant/30 text-on-surface-variant transition-colors hover:bg-surface-container disabled:cursor-not-allowed disabled:opacity-40"
          aria-label="Mês anterior"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <span className="text-xs font-bold capitalize text-on-surface sm:text-sm">
          {formatMonthYear(year, month)}
        </span>
        <button
          type="button"
          onClick={() => shiftMonth(1)}
          disabled={!canGoNext}
          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-outline-variant/30 text-on-surface-variant transition-colors hover:bg-surface-container disabled:cursor-not-allowed disabled:opacity-40"
          aria-label="Próximo mês"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      <div className="grid grid-cols-7 gap-0.5">
        {WEEKDAY_LABELS.map((label, idx) => (
          <span
            key={`${label}-${idx}`}
            className="py-1 text-center text-[9px] font-semibold uppercase tracking-wide text-on-surface-variant/60"
          >
            {label}
          </span>
        ))}

        {cells.map((cell, idx) => {
          if (!cell.day || !cell.iso) {
            return <span key={`empty-${idx}`} className="h-8 w-full" aria-hidden />
          }

          const iso = cell.iso
          const isAllowed = allowedSet.has(iso)
          const isSelected = iso === value
          const isToday = iso === today

          if (!isAllowed) {
            return <span key={iso} className="h-8 w-full" aria-hidden />
          }

          return (
            <button
              key={iso}
              type="button"
              onClick={() => onChange(iso)}
              aria-label={formatCampaignDateOptionLabel(iso)}
              aria-pressed={isSelected}
              className={[
                'flex h-8 w-full cursor-pointer items-center justify-center rounded-lg text-[11px] font-semibold tabular-nums transition-colors',
                isSelected
                  ? 'bg-primary text-on-primary shadow-sm'
                  : isToday
                    ? 'border border-primary/40 text-primary hover:bg-primary/10'
                    : 'text-on-surface hover:bg-surface-container',
              ].join(' ')}
            >
              {cell.day}
            </button>
          )
        })}
      </div>

      {!hideFooter ? (
        <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-outline-variant/30 pt-3">
          {value ? (
            <>
              <span className="text-[11px] font-medium text-on-surface">
                {formatCampaignDateOptionLabel(value)}
              </span>
              <button
                type="button"
                onClick={() => onChange('')}
                className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-outline-variant/40 px-2 py-1 text-[10px] font-semibold text-on-surface-variant hover:bg-surface-container"
              >
                <X className="h-3 w-3" aria-hidden />
                Qualquer data
              </button>
            </>
          ) : (
            <span className="text-[11px] text-on-surface-variant">
              Toque em um dia disponível ou deixe em branco.
            </span>
          )}
        </div>
      ) : null}
    </div>
  )
}
