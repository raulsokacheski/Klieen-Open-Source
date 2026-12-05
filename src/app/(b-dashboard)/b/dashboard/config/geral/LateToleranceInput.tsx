'use client'

import { useState, useTransition } from 'react'
import { CheckCircle2 } from 'lucide-react'
import { setLateTolerance } from '@/lib/actions/business'

const PRESET_OPTIONS = [0, 5, 10, 15, 20, 30] as const

export function LateToleranceInput({ initial }: { initial: number }) {
  const [value, setValue] = useState(initial)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [isPending, startTransition] = useTransition()

  function handleChange(next: number) {
    setValue(next)
    setSaved(false)
    setError(null)
    startTransition(async () => {
      const res = await setLateTolerance(next)
      if (res.error) {
        setError(res.error)
        setValue(value)
      } else {
        setSaved(true)
      }
    })
  }

  return (
    <div className="flex w-full sm:w-auto flex-col items-stretch gap-2 sm:flex-row sm:items-center sm:justify-end shrink-0">
      {error && (
        <span className="text-[10px] text-error leading-snug order-first sm:order-none">{error}</span>
      )}
      <div className="flex items-center justify-start gap-2 sm:justify-end">
        {isPending ? (
          <span className="inline-block w-3.5 h-3.5 border-2 border-primary/30 border-t-primary rounded-full animate-spin shrink-0" />
        ) : saved ? (
          <CheckCircle2 className="w-3.5 h-3.5 text-primary shrink-0" />
        ) : null}
        <div className="-mx-1 max-w-full flex items-center gap-1 overflow-x-auto rounded-xl border border-outline-variant/40 bg-surface-container px-1 py-1 touch-pan-x [scrollbar-width:thin]">
          {PRESET_OPTIONS.map((opt) => (
            <button
              key={opt}
              type="button"
              disabled={isPending}
              onClick={() => {
                if (opt !== value) handleChange(opt)
              }}
              className={[
                'min-h-11 shrink-0 rounded-lg px-3 py-2 text-xs font-semibold transition-colors touch-manipulation cursor-pointer disabled:cursor-not-allowed',
                value === opt
                  ? 'bg-primary text-on-primary'
                  : 'text-on-surface-variant hover:bg-surface-container-high',
              ].join(' ')}
            >
              {opt === 0 ? 'Nunca' : `${opt}m`}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}