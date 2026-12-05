'use client'

import { Clock } from 'lucide-react'
import {
  endTimeAfterStart,
  FIVE_MINUTE_TIME_OPTIONS,
  formatScheduleBlockDuration,
  isValidScheduleBlockTimeRange,
  snapHmToStep,
  timeOptionsAfter,
} from './schedule-block-time'

const SELECT_CLASS =
  'w-full min-h-[40px] cursor-pointer appearance-none rounded-lg border border-outline-variant/40 bg-surface-container-high bg-[length:0.875rem] bg-[right_0.5rem_center] bg-no-repeat py-2 pl-2.5 pr-8 text-sm font-semibold tabular-nums text-on-surface transition-colors hover:border-primary/35 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25'

interface ScheduleBlockTimeRangePickerProps {
  start: string
  end: string
  onStartChange: (value: string) => void
  onEndChange: (value: string) => void
}

function TimeField({
  id,
  label,
  value,
  options,
  onChange,
}: {
  id: string
  label: string
  value: string
  options: string[]
  onChange: (value: string) => void
}) {
  return (
    <label htmlFor={id} className="block min-w-0">
      <span className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-outline">{label}</span>
      <select
        id={id}
        value={value}
        onChange={(ev) => onChange(ev.target.value)}
        className={SELECT_CLASS}
        style={{
          backgroundImage: `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%236b7280' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E")`,
        }}
      >
        {options.map((hm) => (
          <option key={hm} value={hm}>
            {hm}
          </option>
        ))}
      </select>
    </label>
  )
}

export function ScheduleBlockTimeRangePicker({
  start,
  end,
  onStartChange,
  onEndChange,
}: ScheduleBlockTimeRangePickerProps) {
  const safeStart = snapHmToStep(start)
  const safeEnd = endTimeAfterStart(safeStart, end)
  const endOptions = timeOptionsAfter(safeStart)
  const safeEndValue = endOptions.includes(safeEnd) ? safeEnd : (endOptions[0] ?? safeEnd)
  const rangeValid = isValidScheduleBlockTimeRange(safeStart, safeEndValue)
  const duration = rangeValid ? formatScheduleBlockDuration(safeStart, safeEndValue) : null

  function handleStartChange(nextStart: string) {
    const snapped = snapHmToStep(nextStart)
    onStartChange(snapped)
    onEndChange(endTimeAfterStart(snapped, end))
  }

  function handleEndChange(nextEnd: string) {
    onEndChange(snapHmToStep(nextEnd))
  }

  return (
    <section className="rounded-xl border border-outline-variant/30 bg-surface-container-low/80 p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-on-surface">
          <Clock className="h-3.5 w-3.5 text-primary" aria-hidden />
          Horário
        </div>
        {duration ? (
          <span className="text-[11px] font-semibold text-primary">{duration}</span>
        ) : (
          <span className="text-[11px] font-medium text-error">Fim inválido</span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <TimeField
          id="schedule-block-start"
          label="Início"
          value={safeStart}
          options={FIVE_MINUTE_TIME_OPTIONS}
          onChange={handleStartChange}
        />
        <TimeField
          id="schedule-block-end"
          label="Fim"
          value={safeEndValue}
          options={endOptions}
          onChange={handleEndChange}
        />
      </div>
    </section>
  )
}

export function scheduleBlockTimeRangeIsValid(start: string, end: string): boolean {
  const safeStart = snapHmToStep(start)
  const safeEnd = endTimeAfterStart(safeStart, end)
  const endOptions = timeOptionsAfter(safeStart)
  const safeEndValue = endOptions.includes(safeEnd) ? safeEnd : (endOptions[0] ?? safeEnd)
  return isValidScheduleBlockTimeRange(safeStart, safeEndValue)
}
