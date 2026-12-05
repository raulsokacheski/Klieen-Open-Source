'use client'

import { createPortal } from 'react-dom'
import { useEffect, useMemo, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react'
import type { PublicSchedule } from '@/lib/actions/schedule'
import {
  isSelectableBookingDay,
  type ProfessionalRotationContext,
} from '@/lib/booking/selectable-booking-days'
import {
  LocationCalendarDayLegend,
  LocationCalendarUnitOpenDot,
  locationCalendarDayButtonClass,
  resolveLocationCalendarDayState,
} from '@/lib/booking/location-calendar-day-styles'

const WEEKDAY_LABELS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'] as const

function todayIsoLocal(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function buildCalendarDays(year: number, month: number): Array<number | null> {
  const firstDay = new Date(year, month, 1).getDay()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const days: Array<number | null> = Array(firstDay).fill(null)
  for (let day = 1; day <= daysInMonth; day += 1) days.push(day)
  while (days.length % 7 !== 0) days.push(null)
  return days
}

function formatMonthYear(year: number, month: number): string {
  return new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' }).format(
    new Date(year, month, 1),
  )
}

function toIsoDate(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

function parseViewFromIso(iso: string): { year: number; month: number } {
  const [y, m] = iso.split('-').map(Number)
  return { year: y, month: m - 1 }
}

type Props = {
  selectedDate: string
  onSelect: (iso: string) => void
  closedWeekdays: number[]
  closedDates: PublicSchedule['closedDates']
  rotation?: ProfessionalRotationContext
  allowManualTimeInput?: boolean
  allowAnyFutureDay?: boolean
  /** Quando informado, só esses dias ficam abertos (secretaria na unidade destinada). */
  isConfiguredDate?: (iso: string) => boolean
}

export function ManualScheduleMonthPicker({
  selectedDate,
  onSelect,
  closedWeekdays,
  closedDates,
  rotation,
  allowManualTimeInput,
  allowAnyFutureDay = false,
  isConfiguredDate,
}: Props) {
  const [open, setOpen] = useState(false)
  const [mounted, setMounted] = useState(false)
  const today = todayIsoLocal()
  const initialView = parseViewFromIso(selectedDate || today)
  const [viewYear, setViewYear] = useState(initialView.year)
  const [viewMonth, setViewMonth] = useState(initialView.month)

  const closedDateMap = useMemo(
    () => new Map(closedDates.map((item) => [item.date, item.reason])),
    [closedDates],
  )
  const closedDateSet = useMemo(() => new Set(closedDateMap.keys()), [closedDateMap])

  useEffect(() => setMounted(true), [])

  useEffect(() => {
    if (!open) return
    const view = parseViewFromIso(selectedDate || today)
    setViewYear(view.year)
    setViewMonth(view.month)

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('keydown', onKeyDown)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = prevOverflow
    }
  }, [open, selectedDate, today])

  const minView = parseViewFromIso(today)
  const canGoPrev =
    allowManualTimeInput ||
    viewYear > minView.year ||
    (viewYear === minView.year && viewMonth > minView.month)

  const days = useMemo(() => buildCalendarDays(viewYear, viewMonth), [viewYear, viewMonth])
  const restrictToConfigured = Boolean(isConfiguredDate)
  const allowPickNonWorking = allowAnyFutureDay || (!restrictToConfigured && allowManualTimeInput)

  function shiftMonth(delta: number) {
    const next = new Date(viewYear, viewMonth + delta, 1)
    setViewYear(next.getFullYear())
    setViewMonth(next.getMonth())
  }

  function isDayDisabled(iso: string): boolean {
    if (iso < today && !allowManualTimeInput) return true
    const isSelectable = isConfiguredDate
      ? isConfiguredDate(iso) && !closedDateSet.has(iso)
      : isSelectableBookingDay(iso, closedWeekdays, closedDateSet, undefined, false, rotation)
    return !allowPickNonWorking && !isSelectable
  }

  function handleSelect(iso: string) {
    if (isDayDisabled(iso)) return
    onSelect(iso)
    setOpen(false)
  }

  function handleSelectToday() {
    if (isDayDisabled(today)) return
    onSelect(today)
    setOpen(false)
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-outline-variant/40 bg-surface-container-low px-3 py-2.5 text-xs font-semibold text-on-surface-variant transition-colors hover:border-primary/30 hover:bg-primary/5 hover:text-primary"
      >
        <CalendarDays className="h-4 w-4 shrink-0 text-primary" aria-hidden />
        Calendário mensal
      </button>

      {mounted && open
        ? createPortal(
            <div
              className="fixed inset-0 z-[80] flex items-end justify-center bg-black/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-4"
              role="presentation"
              onClick={(event) => {
                if (event.target === event.currentTarget) setOpen(false)
              }}
            >
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="manual-schedule-month-title"
                className="w-full max-w-[20rem] rounded-t-3xl border border-outline-variant/40 bg-surface-container-lowest p-4 shadow-2xl sm:rounded-3xl"
                onClick={(event) => event.stopPropagation()}
              >
                <div className="mb-3 flex items-start justify-between gap-3">
                  <div>
                    <p id="manual-schedule-month-title" className="text-sm font-bold text-on-surface">
                      Escolher data
                    </p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-on-surface-variant">
                      {allowPickNonWorking
                        ? 'Dias fora da grade também podem ser selecionados com confirmação.'
                        : 'Só é possível escolher dias com agenda disponível.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-on-surface-variant transition-colors hover:bg-surface-container-high"
                    aria-label="Fechar"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="rounded-2xl border border-outline-variant/30 bg-surface-container-low p-3">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <button
                      type="button"
                      disabled={!canGoPrev}
                      onClick={() => shiftMonth(-1)}
                      aria-label="Mês anterior"
                      className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-on-surface-variant transition-colors hover:bg-surface-container-high disabled:cursor-not-allowed disabled:opacity-30"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <p className="text-sm font-semibold capitalize text-on-surface">
                      {formatMonthYear(viewYear, viewMonth)}
                    </p>
                    <button
                      type="button"
                      onClick={() => shiftMonth(1)}
                      aria-label="Próximo mês"
                      className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-on-surface-variant transition-colors hover:bg-surface-container-high"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-7 gap-1">
                    {WEEKDAY_LABELS.map((label) => (
                      <span
                        key={label}
                        className="py-1 text-center text-[10px] font-semibold uppercase tracking-wide text-on-surface-variant/60"
                      >
                        {label}
                      </span>
                    ))}
                  </div>

                  <div className="mt-1 grid grid-cols-7 gap-1">
                    {days.map((day, index) => {
                      if (!day) {
                        return <span key={`empty-${index}`} className="h-10 w-full" />
                      }

                      const iso = toIsoDate(viewYear, viewMonth, day)
                      const disabled = isDayDisabled(iso)
                      const isSelected = iso === selectedDate
                      const isToday = iso === today
                      const isHoliday = closedDateMap.has(iso)
                      const isSelectable = isConfiguredDate
                        ? isConfiguredDate(iso) && !closedDateSet.has(iso)
                        : isSelectableBookingDay(
                            iso,
                            closedWeekdays,
                            closedDateSet,
                            undefined,
                            false,
                            rotation,
                          )
                      const isUnitOpen = isSelectable && !isHoliday
                      const dayState = resolveLocationCalendarDayState({
                        isPast: iso < today,
                        isSelected,
                        isHoliday,
                        isUnitOpen,
                        isToday,
                        allowManualOnClosed: allowPickNonWorking,
                        hardDisabled: disabled && (iso >= today || !allowManualTimeInput),
                      })

                      return (
                        <button
                          key={iso}
                          type="button"
                          disabled={disabled}
                          onClick={() => handleSelect(iso)}
                          className={[
                            'relative flex w-full flex-col items-center justify-center rounded-xl text-sm disabled:cursor-not-allowed',
                            locationCalendarDayButtonClass(dayState, 'month'),
                          ].join(' ')}
                        >
                          {day}
                          {!disabled && (isHoliday || (isUnitOpen && !isSelected)) ? (
                            <LocationCalendarUnitOpenDot selected={isSelected} holiday={isHoliday} />
                          ) : null}
                        </button>
                      )
                    })}
                  </div>

                  <LocationCalendarDayLegend className="mt-2.5 border-t border-outline-variant/20 pt-2.5" />
                </div>

                <div className="mt-3 flex gap-2 border-t border-outline-variant/30 pt-3">
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="flex-1 cursor-pointer rounded-xl border border-outline-variant/40 px-3 py-2.5 text-xs font-semibold text-on-surface-variant transition-colors hover:bg-surface-container-high"
                  >
                    Fechar
                  </button>
                  <button
                    type="button"
                    onClick={handleSelectToday}
                    disabled={isDayDisabled(today)}
                    className="flex-1 cursor-pointer rounded-xl bg-primary px-3 py-2.5 text-xs font-semibold text-on-primary transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Hoje
                  </button>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  )
}
