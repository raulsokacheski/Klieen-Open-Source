'use client'

import { useState, useEffect, useTransition } from 'react'
import { ChevronLeft, ChevronRight, Loader2, Clock } from 'lucide-react'
import { getSlotsForReschedule, getWorkingDaysForReschedule, type SlotInfo } from '@/lib/actions/booking-request'
import { ManualQuarterHourPicker } from '@/components/ManualQuarterHourPicker'
import { isSlotStartInPastForDate } from '@/lib/booking/slot-generation'
import {
  LocationCalendarDayLegend,
  LocationCalendarUnitOpenDot,
  locationCalendarDayButtonClass,
  resolveLocationCalendarDayState,
} from '@/lib/booking/location-calendar-day-styles'

const WD = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']
const MONTH_ABBR = [
  'Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun',
  'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez',
]

function todayIso(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function buildCalendarDays(year: number, month: number): (number | null)[] {
  const firstDay = new Date(year, month, 1).getDay()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const days: (number | null)[] = Array(firstDay).fill(null)
  for (let d = 1; d <= daysInMonth; d++) days.push(d)
  while (days.length % 7 !== 0) days.push(null)
  return days
}

function fmtSelDate(iso: string): string {
  const [, m, d] = iso.split('-')
  return `${parseInt(d)} ${MONTH_ABBR[parseInt(m) - 1]}`
}

interface Props {
  requestId: string
  initialDate?: string | null
  locationId?: string | null
  serviceDurationMin?: number
  onDateTimeChange: (date: string, time: string) => void
  onManualTimeUsed?: () => void
  onGridSlotSelect?: () => void
  spacious?: boolean
}

export function ReschedulePicker({
  requestId,
  initialDate,
  locationId,
  serviceDurationMin,
  onDateTimeChange,
  onManualTimeUsed,
  onGridSlotSelect,
  spacious = false,
}: Props) {
  const today = todayIso()
  const startDate = initialDate && initialDate >= today ? initialDate : today

  const [viewYear, setViewYear] = useState(() => parseInt(startDate.slice(0, 4)))
  const [viewMonth, setViewMonth] = useState(() => parseInt(startDate.slice(5, 7)) - 1)
  const [selDate, setSelDate] = useState<string>(startDate)
  const [selTime, setSelTime] = useState<string>('')
  const [slots, setSlots] = useState<SlotInfo[] | null>(null)
  const [loadingSlots, startSlotTransition] = useTransition()
  const [workingDays, setWorkingDays] = useState<Set<number> | null>(null)

  useEffect(() => {
    getWorkingDaysForReschedule(requestId, locationId)
      .then((days) => setWorkingDays(new Set(days)))
      .catch(() => setWorkingDays(null))
  }, [requestId, locationId])

  const days = buildCalendarDays(viewYear, viewMonth)

  useEffect(() => {
    let cancelled = false
    startSlotTransition(async () => {
      try {
        const result = await getSlotsForReschedule(requestId, selDate, {
          locationId: locationId ?? undefined,
          serviceDurationMin: serviceDurationMin,
        })
        if (!cancelled) setSlots(result)
      } catch {
        if (!cancelled) setSlots([])
      }
    })
    return () => {
      cancelled = true
    }
  }, [selDate, requestId, locationId, serviceDurationMin])

  function prevMonth() {
    setViewMonth((m) => {
      if (m === 0) {
        setViewYear((y) => y - 1)
        return 11
      }
      return m - 1
    })
  }

  function nextMonth() {
    setViewMonth((m) => {
      if (m === 11) {
        setViewYear((y) => y + 1)
        return 0
      }
      return m + 1
    })
  }

  function toDayIso(day: number): string {
    return `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  }

  function handleSelectDate(dayIso: string) {
    setSelDate(dayIso)
    setSelTime('')
    onDateTimeChange(dayIso, '')
  }

  function handleSelectTime(time: string) {
    setSelTime(time)
    onGridSlotSelect?.()
    onDateTimeChange(selDate, time)
  }

  function handleManualTime(time: string) {
    if (isSlotStartInPastForDate(selDate, time, serviceDurationMin ?? 15)) return
    setSelTime(time)
    onManualTimeUsed?.()
    onDateTimeChange(selDate, time)
  }

  return (
    <div
      className={
        spacious
          ? 'grid grid-cols-1 items-start gap-4 xl:grid-cols-2'
          : 'grid grid-cols-1 items-start gap-4 sm:grid-cols-2'
      }
    >
      {/* Calendar */}
      <div className="rounded-xl bg-surface-container p-3">
        <div className="mb-3 flex items-center justify-between">
          <button
            type="button"
            onClick={prevMonth}
            aria-label="Mês anterior"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-on-surface-variant transition-colors hover:bg-surface-container-high"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="text-sm font-semibold text-on-surface">
            {MONTH_ABBR[viewMonth]} {viewYear}
          </span>
          <button
            type="button"
            onClick={nextMonth}
            aria-label="Próximo mês"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-on-surface-variant transition-colors hover:bg-surface-container-high"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        <div className="mb-1 grid grid-cols-7">
          {WD.map((w, i) => (
            <span
              key={i}
              className="py-1 text-center text-[10px] font-medium text-on-surface-variant/60"
            >
              {w}
            </span>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1">
          {days.map((day, i) => {
            if (!day) return <span key={`e-${i}`} />
            const dayIso = toDayIso(day)
            const isPast = dayIso < today
            const dayNum = new Date(`${dayIso}T00:00:00`).getDay()
            const isUnitOpen = workingDays === null || workingDays.has(dayNum)
            const isToday = dayIso === today
            const isSel = dayIso === selDate
            const dayState = resolveLocationCalendarDayState({
              isPast,
              isSelected: isSel,
              isUnitOpen,
              isToday,
              allowManualOnClosed: true,
            })
            const showUnitDot = !isPast && isUnitOpen && !isSel

            return (
              <button
                key={`d-${i}`}
                type="button"
                disabled={isPast}
                onClick={() => handleSelectDate(dayIso)}
                className={`relative w-full rounded-lg text-sm ${locationCalendarDayButtonClass(dayState, 'compact')}`}
              >
                {day}
                {showUnitDot ? <LocationCalendarUnitOpenDot /> : null}
              </button>
            )
          })}
        </div>
        <LocationCalendarDayLegend className="mt-2.5 border-t border-outline-variant/20 pt-2.5" />
      </div>

      {/* Time slots */}
      <div className="flex min-h-0 flex-col">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <p className="flex min-w-0 items-center gap-1 text-xs font-medium text-on-surface-variant">
            <Clock className="h-3.5 w-3.5 shrink-0 text-primary" />
            {fmtSelDate(selDate)}
          </p>
            <ManualQuarterHourPicker
              compact
              selectedDate={selDate}
              stepMinutes={15}
              value={selTime || null}
              onChange={handleManualTime}
            />
        </div>

        {loadingSlots ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-5 w-5 animate-spin text-on-surface-variant/50" />
          </div>
        ) : null}

        {!loadingSlots && slots !== null && slots.length === 0 ? (
          <div className="rounded-xl border border-primary/25 bg-primary/5 px-3 py-2">
            <p className="text-sm font-medium text-on-surface">
              Nenhum horário disponível na grade para este dia.
            </p>
            <p className="mt-1 text-xs leading-snug text-on-surface-variant">
              Toque em{' '}
              <span className="font-semibold text-primary">Manual</span> acima para escolher um horário
              fora da agenda habitual.
            </p>
          </div>
        ) : null}

        {!loadingSlots && slots !== null && slots.length > 0 ? (
          <div
            className={
              spacious
                ? 'grid max-h-[320px] grid-cols-3 gap-2 overflow-y-auto pr-0.5 sm:grid-cols-4 lg:max-h-[min(52vh,420px)] lg:grid-cols-3 xl:grid-cols-4'
                : 'grid max-h-[240px] grid-cols-3 gap-2 overflow-y-auto pr-0.5 sm:max-h-[280px] sm:grid-cols-2'
            }
          >
            {slots.map((slot) => {
              const isSel = slot.time === selTime
              let cls =
                'w-full min-h-[44px] cursor-pointer rounded-xl py-2.5 text-center text-sm font-medium transition-colors '
              cls += isSel
                ? 'bg-primary font-semibold text-on-primary'
                : 'bg-surface-container text-on-surface hover:bg-surface-container-high'

              return (
                <button
                  key={slot.time}
                  type="button"
                  onClick={() => handleSelectTime(slot.time)}
                  className={cls}
                >
                  {slot.time}
                </button>
              )
            })}
          </div>
        ) : null}
      </div>
    </div>
  )
}
