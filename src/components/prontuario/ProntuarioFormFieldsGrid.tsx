'use client'

import {
  FORM_FIELDS_GRID_CLASS,
  fieldStorageKey,
  getFieldColSpanClass,
  type FormFieldLike,
} from '@/lib/prontuario/form-fields'
import { ProntuarioFormField } from './ProntuarioFormField'

type FieldWithId = FormFieldLike & { id: string }

export function ProntuarioFormFieldsGrid({
  fields,
  mode,
  values,
  onFieldChange,
}: {
  fields: FieldWithId[]
  mode: 'preview' | 'edit'
  values?: Record<string, unknown>
  onFieldChange?: (fieldId: string, value: unknown) => void
}) {
  if (fields.length === 0) return null

  return (
    <div className={FORM_FIELDS_GRID_CLASS}>
      {fields.map(field => {
        const key = fieldStorageKey(field)
        return (
          <div key={key || field.label} className={`min-w-0 ${getFieldColSpanClass(field.col_span)}`}>
            <ProntuarioFormField
              field={field}
              mode={mode}
              value={values?.[key]}
              onChange={v => onFieldChange?.(key, v)}
            />
          </div>
        )
      })}
    </div>
  )
}
