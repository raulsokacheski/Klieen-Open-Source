'use client'

import { createPortal } from 'react-dom'
import { useEffect, useMemo, useState } from 'react'
import { Clock, X } from 'lucide-react'
import { minSlotStartMinsForDate } from '@/lib/booking/slot-generation'

/** Passo de 5 min — cobre duração de 20 min (:00, :20, :40) e a grade antiga de 15. */
const MINUTES = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55] as const

function p2(n: number) {
  return String(n).padStart(2, '0')
}

function hmToMins(hour: number, minute: number) {
  return hour * 60 + minute
}

function parseTime(value: string | null, fallbackHour: number): { hour: number; minute: number } {
  if (!value || !/^\d{2}:\d{2}$/.test(value)) {
    return { hour: fallbackHour, minute: 0 }
  }
  const [hour, minute] = value.split(':').map(Number)
  return { hour, minute }
}

function formatTime(hour: number, minute: number) {
  return `${p2(hour)}:${p2(minute)}`
}

interface Props {
  value: string | null
  onChange: (time: string) => void
  /** Data do agendamento (yyyy-mm-dd) — no dia atual bloqueia horários passados. */
  selectedDate: string
  startHour?: number
  endHour?: number
  /** Grade mínima para arredondar “agora” (default 15 min). Os minutos escolhíveis vão de 5 em 5. */
  stepMinutes?: number
  /** Inline no painel de horários — botão compacto sem card grande. */
  compact?: boolean
  /** Agendamento manual pelo painel — permite horários já passados no dia atual. */
  allowPastTimes?: boolean
}

export function ManualQuarterHourPicker({
  value,
  onChange,
  selectedDate,
  startHour = 6,
  endHour = 21,
  stepMinutes = 15,
  compact = false,
  allowPastTimes = false,
}: Props) {
  const hours = useMemo(
    () => Array.from({ length: endHour - startHour + 1 }, (_, index) => startHour + index),
    [startHour, endHour],
  )
  const defaultHour = hours[Math.min(4, hours.length - 1)] ?? startHour

  const minMins = useMemo(
    () => (allowPastTimes ? 0 : minSlotStartMinsForDate(selectedDate, stepMinutes)),
    [allowPastTimes, selectedDate, stepMinutes],
  )

  const isTimeAllowed = (hour: number, minute: number) => {
    const mins = hmToMins(hour, minute)
    if (mins < hmToMins(startHour, 0)) return false
    if (mins > hmToMins(endHour, 55)) return false
    return mins >= minMins
  }

  function findFirstAllowedDraft() {
    for (const hour of hours) {
      for (const minute of MINUTES) {
        if (isTimeAllowed(hour, minute)) {
          return { hour, minute }
        }
      }
    }
    return { hour: defaultHour, minute: 0 }
  }

  function clampDraft(hour: number, minute: number) {
    if (isTimeAllowed(hour, minute)) return { hour, minute }
    return findFirstAllowedDraft()
  }

  const [open, setOpen] = useState(false)
  const [draftHour, setDraftHour] = useState(defaultHour)
  const [draftMinute, setDraftMinute] = useState(0)

  function openPicker() {
    const parsed = parseTime(value, defaultHour)
    const hour = hours.includes(parsed.hour) ? parsed.hour : defaultHour
    const minute = MINUTES.includes(parsed.minute as (typeof MINUTES)[number])
      ? parsed.minute
      : 0
    const clamped = clampDraft(hour, minute)
    setDraftHour(clamped.hour)
    setDraftMinute(clamped.minute)
    setOpen(true)
  }

  function pickHour(hour: number) {
    const minute = MINUTES.find((m) => isTimeAllowed(hour, m)) ?? MINUTES[0]
    setDraftHour(hour)
    setDraftMinute(minute)
  }

  function pickMinute(minute: number) {
    if (!isTimeAllowed(draftHour, minute)) return
    setDraftMinute(minute)
  }

  useEffect(() => {
    if (!open) return
    const scrollY = window.scrollY
    const { style } = document.body
    const prevOverflow = style.overflow
    style.overflow = 'hidden'
    return () => {
      style.overflow = prevOverflow
      window.scrollTo(0, scrollY)
    }
  }, [open])

  const hourAngle = ((draftHour + draftMinute / 60) / 24) * 360 - 90
  const minuteAngle = (draftMinute / 60) * 360 - 90
  const draftAllowed = isTimeAllowed(draftHour, draftMinute)
  const isTodayWithPastCutoff = !allowPastTimes && minMins > 0

  function confirm() {
    if (!draftAllowed) return
    onChange(formatTime(draftHour, draftMinute))
    setOpen(false)
  }

  const picker = open ? (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-inverse-surface/45 sm:items-center sm:p-4"
      onClick={(event) => {
        if (event.target === event.currentTarget) setOpen(false)
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Escolher horário"
        className="w-full max-w-sm rounded-t-3xl sm:rounded-3xl bg-surface-container-lowest shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between border-b border-outline-variant/20 px-5 py-4">
          <div className="flex items-center gap-2">
            <Clock className="h-5 w-5 text-primary" />
            <span className="text-base font-bold text-on-surface">Escolher horário</span>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Fechar"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl text-outline hover:bg-surface-container-high"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-5 py-6 flex flex-col items-center gap-5">
          <p className="text-4xl font-black tabular-nums tracking-tight text-on-surface">
            {formatTime(draftHour, draftMinute)}
          </p>

          {isTodayWithPastCutoff ? (
            <p className="text-xs text-center text-on-surface-variant leading-snug px-2">
              Horários já passados hoje não podem ser selecionados.
            </p>
          ) : null}

          <div className="relative w-full max-w-[280px] aspect-square">
            <svg viewBox="0 0 200 200" className="h-full w-full">
              <circle
                cx="100"
                cy="100"
                r="92"
                className="fill-surface-container-low stroke-outline-variant/30"
                strokeWidth="2"
              />
              <circle cx="100" cy="100" r="4" className="fill-primary" />

              <line
                x1="100"
                y1="100"
                x2="100"
                y2="52"
                className="stroke-primary"
                strokeWidth="4"
                strokeLinecap="round"
                transform={`rotate(${hourAngle} 100 100)`}
              />
              <line
                x1="100"
                y1="100"
                x2="100"
                y2="38"
                className="stroke-on-surface-variant"
                strokeWidth="2.5"
                strokeLinecap="round"
                transform={`rotate(${minuteAngle} 100 100)`}
              />

              {hours.map((hour, index) => {
                const angle = (index / hours.length) * 2 * Math.PI - Math.PI / 2
                const x = 100 + 72 * Math.cos(angle)
                const y = 100 + 72 * Math.sin(angle)
                const hourAllowed = MINUTES.some((m) => isTimeAllowed(hour, m))
                const selected = hour === draftHour
                return (
                  <g key={hour} opacity={hourAllowed ? 1 : 0.28}>
                    <circle
                      cx={x}
                      cy={y}
                      r={selected ? 14 : 11}
                      className={
                        selected
                          ? 'fill-primary stroke-primary'
                          : 'fill-surface-container-lowest stroke-outline-variant/40'
                      }
                      strokeWidth="1.5"
                    />
                    <text
                      x={x}
                      y={y + 4}
                      textAnchor="middle"
                      className={`text-[11px] font-bold ${selected ? 'fill-on-primary' : 'fill-on-surface'}`}
                      style={{ pointerEvents: 'none' }}
                    >
                      {hour}
                    </text>
                  </g>
                )
              })}
            </svg>

            {hours.map((hour, index) => {
              const angle = (index / hours.length) * 2 * Math.PI - Math.PI / 2
              const x = 100 + 72 * Math.cos(angle)
              const y = 100 + 72 * Math.sin(angle)
              const hourAllowed = MINUTES.some((m) => isTimeAllowed(hour, m))
              return (
                <button
                  key={`hit-${hour}`}
                  type="button"
                  disabled={!hourAllowed}
                  aria-label={`${p2(hour)} horas`}
                  onClick={() => pickHour(hour)}
                  className={[
                    'absolute z-10 h-10 w-10 -translate-x-1/2 -translate-y-1/2 rounded-full',
                    hourAllowed
                      ? 'cursor-pointer'
                      : 'cursor-not-allowed',
                  ].join(' ')}
                  style={{
                    left: `${(x / 200) * 100}%`,
                    top: `${(y / 200) * 100}%`,
                  }}
                />
              )
            })}
          </div>

          <div className="grid w-full grid-cols-4 gap-2 sm:grid-cols-6">
            {MINUTES.map((minute) => {
              const selected = draftMinute === minute
              const allowed = isTimeAllowed(draftHour, minute)
              return (
                <button
                  key={minute}
                  type="button"
                  disabled={!allowed}
                  onClick={() => pickMinute(minute)}
                  className={[
                    'min-h-[44px] rounded-xl text-sm font-bold transition-colors',
                    !allowed
                      ? 'cursor-not-allowed bg-surface-container-high/50 text-outline opacity-40'
                      : selected
                      ? 'bg-primary text-on-primary cursor-pointer'
                      : 'bg-surface-container-high text-on-surface hover:bg-surface-container-highest cursor-pointer',
                  ].join(' ')}
                >
                  :{p2(minute)}
                </button>
              )
            })}
          </div>

          <button
            type="button"
            onClick={confirm}
            disabled={!draftAllowed}
            className="w-full min-h-[48px] rounded-2xl bg-primary text-on-primary text-sm font-bold cursor-pointer hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45"
          >
            Confirmar {formatTime(draftHour, draftMinute)}
          </button>
        </div>
      </div>
    </div>
  ) : null

  if (compact) {
    return (
      <>
        <button
          type="button"
          onClick={openPicker}
          aria-label={value ? `Horário manual ${value}` : 'Escolher horário manual'}
          className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-xl border border-primary/25 bg-primary/5 px-3 py-2 text-left transition-colors hover:border-primary/40 hover:bg-primary/10"
        >
          <Clock className="h-4 w-4 shrink-0 text-primary" />
          <span className="text-sm font-bold tabular-nums text-on-surface">
            {value ?? 'Manual'}
          </span>
        </button>

        {typeof document !== 'undefined' && picker ? createPortal(picker, document.body) : null}
      </>
    )
  }

  return (
    <>
      <button
        type="button"
        onClick={openPicker}
        className="mt-2 flex w-full min-h-[52px] cursor-pointer items-center gap-3 rounded-xl border border-outline-variant/40 bg-surface-container-high px-4 py-3 text-left transition-colors hover:border-primary/30 hover:bg-surface-container-highest"
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-primary/10">
          <Clock className="h-5 w-5 text-primary" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-[10px] font-semibold uppercase tracking-wide text-outline">
            Horário
          </span>
          <span className="block text-lg font-bold tabular-nums text-on-surface">
            {value ?? 'Toque para escolher'}
          </span>
        </span>
      </button>

      {typeof document !== 'undefined' && picker ? createPortal(picker, document.body) : null}
    </>
  )
}
