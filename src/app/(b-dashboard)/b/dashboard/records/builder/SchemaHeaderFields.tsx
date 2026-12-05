'use client'

import { RecordFieldError } from '../RecordFieldError'
import { RECORD_FIELD_IDS } from '../record-form-error-feedback'
import { SCHEMA_COLORS } from './constants'
import type { RecordsBuilderState } from './useRecordsBuilderState'

const inputClass =
  'h-11 w-full min-w-0 rounded-lg border border-primary/30 bg-primary/[0.06] px-3 text-base text-on-surface placeholder:text-on-surface-variant/50 focus:border-primary/50 focus:bg-surface focus:outline-none focus:ring-2 focus:ring-primary/25 dark:bg-primary/[0.1] sm:h-8 sm:px-2.5 sm:text-sm'

function ColorSwatches({
  value,
  onChange,
  size = 'md',
}: {
  value: string
  onChange: (color: string) => void
  size?: 'sm' | 'md'
}) {
  const dot = size === 'sm' ? 'h-7 w-7 sm:h-5 sm:w-5' : 'h-8 w-8 sm:h-6 sm:w-6'
  return (
    <div className="flex flex-wrap items-center gap-1">
      {SCHEMA_COLORS.map(color => (
        <button
          key={color}
          type="button"
          onClick={() => onChange(color)}
          className={`${dot} shrink-0 cursor-pointer rounded-full border-2 transition-all`}
          style={{
            backgroundColor: color,
            borderColor: value === color ? 'white' : 'transparent',
            boxShadow: value === color ? `0 0 0 2px ${color}` : 'none',
          }}
          aria-label={`Cor ${color}`}
        />
      ))}
    </div>
  )
}

export function SchemaHeaderFields({
  state,
  compact = false,
  nameError,
  descriptionError,
  onClearNameError,
  onClearDescriptionError,
}: {
  state: RecordsBuilderState
  compact?: boolean
  nameError?: string | null
  descriptionError?: string | null
  onClearNameError?: () => void
  onClearDescriptionError?: () => void
}) {
  if (compact) {
    return (
      <div className="flex min-w-0 flex-1 items-start gap-2">
        <div className="min-w-0 max-w-[11rem] shrink xl:max-w-[14rem]">
          <input
            id={RECORD_FIELD_IDS.name}
            type="text"
            value={state.name}
            onChange={e => {
              state.setName(e.target.value)
              onClearNameError?.()
            }}
            className={inputClass}
            maxLength={120}
            placeholder="Nome da ficha *"
            aria-label="Nome da ficha"
            aria-invalid={!!nameError}
          />
          <RecordFieldError message={nameError} />
        </div>
        <div className="hidden min-w-[8rem] flex-1 sm:block">
          <input
            id={RECORD_FIELD_IDS.description}
            type="text"
            value={state.description}
            onChange={e => {
              state.setDescription(e.target.value)
              onClearDescriptionError?.()
            }}
            className={inputClass}
            maxLength={500}
            placeholder="Descrição (opcional)"
            aria-label="Descrição da ficha"
            aria-invalid={!!descriptionError}
          />
          <RecordFieldError message={descriptionError} />
        </div>
        <div className="hidden shrink-0 md:block">
          <ColorSwatches value={state.color} onChange={state.setColor} size="sm" />
        </div>
      </div>
    )
  }

  return (
    <div className="grid min-w-0 gap-2">
      <div className="min-w-0">
        <label className="mb-0.5 block text-[10px] font-semibold uppercase tracking-wide text-on-surface-variant">
          Nome *
        </label>
        <input
          id={RECORD_FIELD_IDS.name}
          type="text"
          value={state.name}
          onChange={e => {
            state.setName(e.target.value)
            onClearNameError?.()
          }}
          className={inputClass}
          maxLength={120}
          placeholder="Nome da ficha"
          aria-label="Nome da ficha"
          aria-invalid={!!nameError}
        />
        <RecordFieldError message={nameError} />
      </div>
      <div className="min-w-0">
        <label className="mb-0.5 block text-[10px] font-semibold uppercase tracking-wide text-on-surface-variant">
          Descrição
        </label>
        <input
          id={RECORD_FIELD_IDS.description}
          type="text"
          value={state.description}
          onChange={e => {
            state.setDescription(e.target.value)
            onClearDescriptionError?.()
          }}
          className={inputClass}
          maxLength={500}
          placeholder="Quando usar?"
          aria-label="Descrição da ficha"
          aria-invalid={!!descriptionError}
        />
        <RecordFieldError message={descriptionError} />
      </div>
      <div>
        <label className="mb-0.5 block text-[10px] font-semibold uppercase tracking-wide text-on-surface-variant">
          Cor
        </label>
        <ColorSwatches value={state.color} onChange={state.setColor} />
      </div>
    </div>
  )
}
