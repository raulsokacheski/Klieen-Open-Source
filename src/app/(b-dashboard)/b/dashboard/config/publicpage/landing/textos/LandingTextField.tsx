'use client'

import type { TextFieldDef, UiFieldDef } from './textsFormConfig'

const inputClass =
  'rounded-xl border border-outline-variant/40 px-3 py-2 text-sm bg-surface-container-lowest w-full'

interface TextProps {
  field: TextFieldDef
  value: string
  onChange: (value: string) => void
}

export function LandingTextField({ field, value, onChange }: TextProps) {
  return (
    <label
      className={[
        'flex flex-col gap-1.5',
        field.wide ? 'md:col-span-2' : '',
      ].join(' ')}
    >
      <span className="text-xs font-semibold text-on-surface-variant">{field.label}</span>
      {field.type === 'textarea' ? (
        <textarea
          name={`text_${field.key}`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          rows={3}
          className={inputClass}
        />
      ) : (
        <input
          name={`text_${field.key}`}
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={inputClass}
        />
      )}
    </label>
  )
}

interface UiProps {
  field: UiFieldDef
  value: string
  onChange: (value: string) => void
}

export function LandingUiField({ field, value, onChange }: UiProps) {
  const readOnly = field.readOnly === true

  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-xs font-semibold text-on-surface-variant">
        {field.label}
        {readOnly ? (
          <span className="ml-2 rounded-full bg-surface-container px-2 py-0.5 text-[10px] font-medium text-on-surface-variant">
            Somente leitura
          </span>
        ) : null}
      </span>
      <input
        name={`ui_${field.key}`}
        type="text"
        value={value}
        onChange={(e) => {
          if (!readOnly) onChange(e.target.value)
        }}
        readOnly={readOnly}
        aria-readonly={readOnly}
        className={[
          inputClass,
          readOnly
            ? 'cursor-not-allowed bg-surface-container-low text-on-surface-variant'
            : '',
        ].join(' ')}
      />
    </label>
  )
}
