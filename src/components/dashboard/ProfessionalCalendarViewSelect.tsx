'use client'

import { useState, useTransition } from 'react'
import { CheckCircle2 } from 'lucide-react'
import {
  setProfessionalDefaultCalendarView,
  type CalendarDefaultView,
} from '@/lib/actions/professionals'

export function ProfessionalCalendarViewSelect({
  professionalId,
  initial,
}: {
  professionalId: string
  initial: CalendarDefaultView
}) {
  const [value, setValue] = useState<CalendarDefaultView>(initial)
  const [isPending, startTransition] = useTransition()
  const [saved, setSaved] = useState(false)

  const onChange = (next: CalendarDefaultView) => {
    const prev = value
    setValue(next)
    setSaved(false)
    startTransition(async () => {
      const res = await setProfessionalDefaultCalendarView(professionalId, next)
      if (res.error) setValue(prev)
      else {
        setSaved(true)
        setTimeout(() => setSaved(false), 2000)
      }
    })
  }

  return (
    <div className="flex w-full sm:w-auto shrink-0 flex-col gap-2 sm:flex-row sm:items-center sm:justify-end sm:gap-2">
      <div className="flex items-center justify-end gap-2 sm:contents">
        {isPending ? (
          <span className="inline-block w-3.5 h-3.5 border-2 border-primary/30 border-t-primary rounded-full animate-spin shrink-0" />
        ) : saved ? (
          <CheckCircle2 className="w-3.5 h-3.5 text-primary shrink-0" />
        ) : null}
      </div>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as CalendarDefaultView)}
        disabled={isPending}
        className="min-h-11 w-full sm:w-auto min-w-[12rem] rounded-xl border border-outline-variant bg-surface-container px-3 py-2 text-sm font-medium text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/30 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer touch-manipulation"
        aria-label="Visualização padrão da agenda"
      >
        <option value="week">Semanal</option>
        <option value="month">Mensal</option>
      </select>
    </div>
  )
}
