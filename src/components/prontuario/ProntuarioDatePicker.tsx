'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Calendar, ChevronLeft, ChevronRight } from 'lucide-react'
import { FORM_FIELD_INPUT_CLASS } from '@/lib/prontuario/form-fields'

const WEEKDAY_LABELS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'] as const

function getTodayIso(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

function parseIsoDate(value?: string | null): Date | null {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const parsed = new Date(`${value}T12:00:00`)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

function buildCalendarDays(year: number, month: number): Array<number | null> {
  const firstDay = new Date(year, month, 1).getDay()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const days: Array<number | null> = Array(firstDay).fill(null)

  for (let day = 1; day <= daysInMonth; day += 1) {
    days.push(day)
  }

  while (days.length % 7 !== 0) {
    days.push(null)
  }

  return days
}

function formatMonthYear(year: number, month: number): string {
  return new Intl.DateTimeFormat('pt-BR', {
    month: 'long',
    year: 'numeric',
  }).format(new Date(year, month, 1))
}

function formatDisplayDate(value: string): string {
  return new Date(`${value}T12:00:00`).toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  })
}

function toIsoDate(year: number, month: number, day: number): string {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

function shiftMonth(year: number, month: number, delta: number): { year: number; month: number } {
  const next = new Date(year, month + delta, 1)
  return { year: next.getFullYear(), month: next.getMonth() }
}

function MiniCalendar({
  year,
  month,
  selectedDate,
  onSelectDate,
}: {
  year: number
  month: number
  selectedDate?: string
  onSelectDate?: (isoDate: string) => void
}) {
  const todayIso = getTodayIso()
  const days = useMemo(() => buildCalendarDays(year, month), [year, month])

  return (
    <>
      <div className="mt-3 grid grid-cols-7 gap-1">
        {WEEKDAY_LABELS.map(day => (
          <span
            key={day}
            className="text-center text-[10px] font-semibold uppercase tracking-wide text-on-surface-variant/60"
          >
            {day}
          </span>
        ))}
      </div>

      <div className="mt-1 grid grid-cols-7 gap-1">
        {days.map((day, index) => {
          if (!day) {
            return <span key={`empty-${year}-${month}-${index}`} className="h-8 w-full" />
          }

          const isoDate = toIsoDate(year, month, day)
          const isSelected = isoDate === selectedDate
          const isToday = isoDate === todayIso

          return (
            <button
              key={isoDate}
              type="button"
              onClick={() => onSelectDate?.(isoDate)}
              disabled={!onSelectDate}
              className={`h-8 w-full rounded-lg text-xs transition-colors ${
                isSelected
                  ? 'bg-primary font-semibold text-on-primary'
                  : isToday
                    ? 'border border-primary/40 text-primary'
                    : 'text-on-surface hover:bg-surface-container-high'
              } ${onSelectDate ? 'cursor-pointer' : 'cursor-default'}`}
            >
              {day}
            </button>
          )
        })}
      </div>
    </>
  )
}

export function ProntuarioDatePreview({ value }: { value?: string }) {
  return (
    <div
      className={`${FORM_FIELD_INPUT_CLASS} pointer-events-none flex items-center justify-between gap-3 text-left ${
        value ? 'text-on-surface' : 'text-on-surface-variant/60'
      }`}
    >
      <span className="truncate">{value ? formatDisplayDate(value) : 'Selecionar data'}</span>
      <Calendar className="h-4 w-4 shrink-0 text-on-surface-variant" />
    </div>
  )
}

export function ProntuarioDatePicker({
  value,
  onChange,
  placeholder = 'Selecionar data',
}: {
  value?: string
  onChange?: (next: string) => void
  placeholder?: string
}) {
  const selected = parseIsoDate(value)
  const initialView = selected ?? parseIsoDate(getTodayIso())!

  const [isOpen, setIsOpen] = useState(false)
  const [viewYear, setViewYear] = useState(initialView.getFullYear())
  const [viewMonth, setViewMonth] = useState(initialView.getMonth())
  const containerRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (!isOpen) return

    function handlePointerDown(event: PointerEvent) {
      const target = event.target as Node | null
      if (containerRef.current && target && !containerRef.current.contains(target)) {
        setIsOpen(false)
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setIsOpen(false)
    }

    document.addEventListener('pointerdown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen])

  function handlePrevMonth() {
    const next = shiftMonth(viewYear, viewMonth, -1)
    setViewYear(next.year)
    setViewMonth(next.month)
  }

  function handleNextMonth() {
    const next = shiftMonth(viewYear, viewMonth, 1)
    setViewYear(next.year)
    setViewMonth(next.month)
  }

  function handleSelectDate(isoDate: string) {
    onChange?.(isoDate)
    setIsOpen(false)
  }

  function handleSelectToday() {
    const todayIso = getTodayIso()
    const today = parseIsoDate(todayIso)
    if (!today) return
    setViewYear(today.getFullYear())
    setViewMonth(today.getMonth())
    onChange?.(todayIso)
    setIsOpen(false)
  }

  function handleClear() {
    onChange?.('')
    setIsOpen(false)
  }

  function handleToggleOpen() {
    if (!isOpen) {
      const currentView = selected ?? parseIsoDate(getTodayIso())!
      setViewYear(currentView.getFullYear())
      setViewMonth(currentView.getMonth())
    }

    setIsOpen(open => !open)
  }

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={handleToggleOpen}
        className={`${FORM_FIELD_INPUT_CLASS} flex items-center justify-between gap-3 text-left ${
          value ? 'text-on-surface' : 'text-on-surface-variant/60'
        }`}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
      >
        <span className="inline-flex min-w-0 items-center gap-2">
          <Calendar className="h-4 w-4 shrink-0 text-on-surface-variant" />
          <span className="truncate">{value ? formatDisplayDate(value) : placeholder}</span>
        </span>
        <Calendar className="h-4 w-4 shrink-0 text-on-surface-variant/70" />
      </button>

      {isOpen ? (
        <div className="absolute left-0 top-full z-30 mt-2 w-[17rem] max-w-[calc(100vw-2rem)] rounded-2xl border border-outline-variant/25 bg-surface-container p-3 shadow-ambient">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={handlePrevMonth}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-on-surface-variant transition-colors hover:bg-surface-container-high"
              aria-label="Mes anterior"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <p className="text-sm font-semibold capitalize text-on-surface">
              {formatMonthYear(viewYear, viewMonth)}
            </p>
            <button
              type="button"
              onClick={handleNextMonth}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-on-surface-variant transition-colors hover:bg-surface-container-high"
              aria-label="Proximo mes"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <MiniCalendar
            year={viewYear}
            month={viewMonth}
            selectedDate={value}
            onSelectDate={handleSelectDate}
          />

          <div className="mt-3 flex items-center justify-between gap-2 border-t border-outline-variant/20 pt-3">
            <button
              type="button"
              onClick={handleClear}
              className="cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-medium text-on-surface-variant transition-colors hover:bg-surface-container-high"
            >
              Limpar
            </button>
            <button
              type="button"
              onClick={handleSelectToday}
              className="cursor-pointer rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary transition-opacity hover:opacity-90"
            >
              Hoje
            </button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
