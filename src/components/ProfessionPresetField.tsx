'use client'

import { useEffect, useId, useMemo, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { ProfessionPickerModal } from '@/components/ProfessionPickerModal'
import {
  PRESET_SELECT_OTHER,
  parseProfessionChoice,
} from '@/lib/constants/health-specialties'

type Props = {
  defaultValue: string | null | undefined
  name?: string
  showLabel?: boolean
  label?: string
  labelClassName?: string
  selectClassName: string
  otherInputClassName: string
  emptyOptionLabel: string
  selectId?: string
  ariaLabel?: string
  otherPlaceholder?: string
  /** Valor efetivo enviado no hidden (preset ou texto “Outra”). Útil para filtrar áreas de atuação. */
  onResolvedProfessionChange?: (resolved: string) => void
}

export function ProfessionPresetField({
  defaultValue,
  name = 'profession',
  showLabel = true,
  label = 'Profissão',
  labelClassName = '',
  selectClassName,
  otherInputClassName,
  emptyOptionLabel,
  selectId,
  ariaLabel,
  otherPlaceholder = 'Digite a profissão',
  onResolvedProfessionChange,
}: Props) {
  const generatedId = useId()
  const triggerId = selectId ?? generatedId

  const initial = useMemo(() => parseProfessionChoice(defaultValue), [defaultValue])
  const [choice, setChoice] = useState(initial.choice)
  const [custom, setCustom] = useState(initial.custom)
  const [open, setOpen] = useState(false)

  const resolved = choice === PRESET_SELECT_OTHER ? custom.trim() : choice
  const hiddenValue = resolved

  const triggerLabel =
    choice === ''
      ? emptyOptionLabel
      : choice === PRESET_SELECT_OTHER
        ? custom.trim() || 'Outra (digitar)'
        : choice

  useEffect(() => {
    onResolvedProfessionChange?.(hiddenValue)
  }, [hiddenValue, onResolvedProfessionChange])

  function selectOption(value: string) {
    setChoice(value)
    if (value !== PRESET_SELECT_OTHER) setCustom('')
  }

  return (
    <div className="space-y-2">
      {showLabel && (
        <label htmlFor={triggerId} className={labelClassName}>
          {label}
        </label>
      )}

      <button
        id={triggerId}
        type="button"
        aria-label={showLabel ? undefined : ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        className={
          selectClassName +
          ' flex cursor-pointer items-center justify-between gap-2 text-left'
        }
      >
        <span
          className={
            'min-w-0 flex-1 truncate ' +
            (choice === '' ? 'text-on-surface-variant/70' : 'text-on-surface')
          }
        >
          {triggerLabel}
        </span>
        <ChevronDown
          className="h-4 w-4 shrink-0 text-on-surface-variant"
          aria-hidden
        />
      </button>

      <ProfessionPickerModal
        open={open}
        onClose={() => setOpen(false)}
        selectedValue={choice}
        emptyOptionLabel={emptyOptionLabel}
        onSelect={selectOption}
      />

      {choice === PRESET_SELECT_OTHER && (
        <input
          type="text"
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          placeholder={otherPlaceholder}
          className={otherInputClassName}
          autoComplete="off"
        />
      )}
      <input type="hidden" name={name} value={hiddenValue} readOnly />
    </div>
  )
}
