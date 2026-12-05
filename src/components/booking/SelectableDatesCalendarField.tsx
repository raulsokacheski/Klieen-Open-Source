'use client'

import { useEffect, useState } from 'react'
import { CalendarDays, ChevronDown, X } from 'lucide-react'
import { createPortal } from 'react-dom'
import { SelectableDatesCalendar } from '@/components/booking/SelectableDatesCalendar'
import { formatCampaignDateOptionLabel } from '@/lib/booking/selectable-booking-days'

const triggerClass =
  'inline-flex min-h-11 w-full max-w-full cursor-pointer items-center justify-between gap-2 rounded-xl border border-outline-variant/50 bg-surface-container-high px-4 py-2.5 text-sm text-on-surface transition-colors hover:bg-surface-container focus:outline-none focus:ring-2 focus:ring-primary/40 disabled:cursor-not-allowed disabled:opacity-50 sm:max-w-[20rem]'

type Props = {
  availableDates: string[]
  value: string
  onChange: (value: string) => void
  disabled?: boolean
  id?: string
  describedBy?: string
}

export function SelectableDatesCalendarField({
  availableDates,
  value,
  onChange,
  disabled = false,
  id,
  describedBy,
}: Props) {
  const [open, setOpen] = useState(false)
  const [mounted, setMounted] = useState(false)

  useEffect(() => setMounted(true), [])

  useEffect(() => {
    if (!open) return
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
  }, [open])

  function handleSelect(iso: string) {
    onChange(iso)
    setOpen(false)
  }

  const triggerLabel = value
    ? formatCampaignDateOptionLabel(value)
    : disabled
      ? 'Selecione um profissional'
      : availableDates.length === 0
        ? 'Sem datas disponíveis'
        : 'Qualquer data'

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          id={id}
          aria-describedby={describedBy}
          aria-haspopup="dialog"
          aria-expanded={open}
          disabled={disabled || availableDates.length === 0}
          onClick={() => setOpen(true)}
          className={triggerClass}
        >
          <span className="inline-flex min-w-0 items-center gap-2">
            <CalendarDays className="h-4 w-4 shrink-0 text-primary" aria-hidden />
            <span className="truncate text-left">{triggerLabel}</span>
          </span>
          <ChevronDown className="h-4 w-4 shrink-0 text-outline" aria-hidden />
        </button>

        {value ? (
          <button
            type="button"
            onClick={() => onChange('')}
            className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-outline-variant/40 px-2.5 py-2 text-[11px] font-semibold text-on-surface-variant transition-colors hover:bg-surface-container-high"
          >
            <X className="h-3.5 w-3.5" aria-hidden />
            Limpar
          </button>
        ) : null}
      </div>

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
                aria-labelledby="campaign-date-dialog-title"
                className="w-full max-w-[20rem] rounded-t-3xl border border-outline-variant/40 bg-surface-container-lowest p-4 shadow-2xl sm:rounded-3xl"
                onClick={(event) => event.stopPropagation()}
              >
                <div className="mb-3 flex items-start justify-between gap-3">
                  <div>
                    <p
                      id="campaign-date-dialog-title"
                      className="text-sm font-bold text-on-surface"
                    >
                      Escolher data
                    </p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-on-surface-variant">
                      Só aparecem dias com horário disponível.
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

                <SelectableDatesCalendar
                  availableDates={availableDates}
                  value={value}
                  onChange={handleSelect}
                  hideFooter
                />

                <div className="mt-3 flex gap-2 border-t border-outline-variant/30 pt-3">
                  <button
                    type="button"
                    onClick={() => {
                      onChange('')
                      setOpen(false)
                    }}
                    className="flex-1 cursor-pointer rounded-xl border border-outline-variant/40 px-3 py-2.5 text-xs font-semibold text-on-surface-variant transition-colors hover:bg-surface-container-high"
                  >
                    Qualquer data
                  </button>
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="flex-1 cursor-pointer rounded-xl bg-primary px-3 py-2.5 text-xs font-semibold text-on-primary transition-opacity hover:opacity-90"
                  >
                    Fechar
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
