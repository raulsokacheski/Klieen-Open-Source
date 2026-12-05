'use client'

import { List } from 'lucide-react'
import type { ProntuarioFieldType } from '@/lib/actions/prontuario'
import {
  FORM_FIELD_INPUT_CLASS,
  FORM_FIELD_LABEL_CLASS,
  type FormFieldLike,
} from '@/lib/prontuario/form-fields'
import { ProntuarioDatePicker, ProntuarioDatePreview } from './ProntuarioDatePicker'

const CHOICE_OPTIONS = ['Sim', 'Não'] as const

type ChoiceValue = (typeof CHOICE_OPTIONS)[number]

function ChoiceButtons({
  value,
  onChange,
  disabled,
}: {
  value: string | undefined
  onChange?: (next: string) => void
  disabled?: boolean
}) {
  return (
    <div className="flex flex-wrap gap-2" role="group">
      {CHOICE_OPTIONS.map(opt => {
        const selected = value === opt
        return (
          <button
            key={opt}
            type="button"
            disabled={disabled}
            onClick={() => onChange?.(opt)}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-all disabled:cursor-default ${
              selected
                ? 'border-primary bg-primary/10 text-primary'
                : 'border-outline-variant/40 text-on-surface-variant hover:border-primary/40'
            }`}
          >
            <span
              className={`h-3.5 w-3.5 shrink-0 rounded-full border ${
                selected ? 'border-primary bg-primary' : 'border-outline-variant'
              }`}
              aria-hidden
            />
            {opt}
          </button>
        )
      })}
    </div>
  )
}

function PreviewControl({ field }: { field: FormFieldLike }) {
  const muted = `${FORM_FIELD_INPUT_CLASS} pointer-events-none text-on-surface-variant/50`

  switch (field.field_type) {
    case 'text':
    case 'number':
      return <div className={`${muted} h-10`} />
    case 'date':
      return <ProntuarioDatePreview />
    case 'textarea':
      return <div className={`${muted} h-20`} />
    case 'select':
      return (
        <div className="flex flex-wrap gap-1.5">
          {(field.options?.length ? field.options : ['Opção 1', 'Opção 2']).map(opt => (
            <span
              key={opt}
              className="inline-flex items-center gap-1 rounded-xl border border-outline-variant/30 bg-surface-container-high px-2.5 py-1.5 text-xs text-on-surface-variant"
            >
              <List className="h-3 w-3 opacity-40" aria-hidden />
              {opt}
            </span>
          ))}
        </div>
      )
    case 'checkbox':
      return <ChoiceButtons value={undefined} disabled />
    default:
      return null
  }
}

export function ProntuarioFormField({
  field,
  mode,
  value,
  onChange,
  showTypeHint = false,
}: {
  field: FormFieldLike
  mode: 'preview' | 'edit'
  value?: unknown
  onChange?: (next: unknown) => void
  showTypeHint?: boolean
}) {
  const strValue = value !== undefined && value !== null ? String(value) : ''

  return (
    <div className="min-w-0">
      <div className="mb-1 flex items-baseline gap-2">
        <label className={FORM_FIELD_LABEL_CLASS}>
          {field.label?.trim() ? field.label : (
            <span className="italic normal-case">Campo sem nome</span>
          )}
          {field.is_required && <span className="text-error ml-0.5">*</span>}
        </label>
        {showTypeHint && mode === 'preview' && (
          <span className="text-[9px] font-medium uppercase tracking-wide text-outline">
            {field.field_type}
          </span>
        )}
      </div>

      {mode === 'preview' ? (
        <PreviewControl field={field} />
      ) : (
        <>
          {(field.field_type === 'text' || field.field_type === 'number') && (
            <input
              type={field.field_type === 'number' ? 'number' : 'text'}
              inputMode={field.field_type === 'number' ? 'decimal' : undefined}
              value={strValue}
              onChange={e => onChange?.(e.target.value)}
              placeholder={field.placeholder ?? ''}
              className={FORM_FIELD_INPUT_CLASS}
              required={field.is_required}
            />
          )}
          {field.field_type === 'date' && (
            <ProntuarioDatePicker
              value={strValue}
              onChange={next => onChange?.(next)}
              placeholder={field.placeholder ?? 'Selecionar data'}
            />
          )}
          {field.field_type === 'textarea' && (
            <textarea
              value={strValue}
              onChange={e => onChange?.(e.target.value)}
              placeholder={field.placeholder ?? ''}
              rows={3}
              className={`${FORM_FIELD_INPUT_CLASS} resize-y min-h-[5rem]`}
              required={field.is_required}
            />
          )}
          {field.field_type === 'select' && (
            <ChoiceButtons
              value={strValue || undefined}
              onChange={onChange}
            />
          )}
          {field.field_type === 'checkbox' && (
            <ChoiceButtons
              value={strValue as ChoiceValue | undefined}
              onChange={onChange}
            />
          )}
        </>
      )}
    </div>
  )
}

export type { ProntuarioFieldType }
