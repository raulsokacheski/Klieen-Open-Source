import type { ProntuarioFieldType, SchemaField } from '@/lib/actions/prontuario'

/** Formato mínimo de campo usado no builder e no preenchimento. */
export type FormFieldLike = Pick<
  SchemaField,
  'label' | 'field_type' | 'placeholder' | 'options' | 'is_required' | 'col_span'
> & {
  id?: string
}

export const FORM_FIELD_INPUT_CLASS =
  'w-full px-3 py-2.5 rounded-xl bg-surface border border-outline-variant/40 text-sm text-on-surface placeholder:text-on-surface-variant/40 focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary/50 transition text-sm'

export const FORM_FIELD_LABEL_CLASS =
  'block text-[10px] font-semibold text-on-surface-variant uppercase tracking-wide mb-1'

export const FORM_FIELDS_GRID_CLASS = 'grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3'

export function getFieldColSpanClass(colSpan: 1 | 2 | 3): string {
  if (colSpan === 3) return 'sm:col-span-2 lg:col-span-3'
  if (colSpan === 2) return 'sm:col-span-2 lg:col-span-2'
  return 'lg:col-span-1'
}

export function getFieldTypeLabel(type: ProntuarioFieldType): string {
  const labels: Record<ProntuarioFieldType, string> = {
    text: 'Texto curto',
    textarea: 'Texto longo',
    number: 'Número',
    date: 'Data',
    select: 'Seleção',
    checkbox: 'Sim / Não',
  }
  return labels[type]
}

export function fieldStorageKey(field: FormFieldLike & { id?: string }): string {
  return field.id ?? ''
}

export function validateCustomFormData(
  fields: Array<FormFieldLike & { id: string }>,
  data: Record<string, unknown>,
): string | null {
  for (const field of fields) {
    if (!field.is_required) continue
    const key = field.id
    if (!key) continue
    const value = data[key]
    if (value === undefined || value === null || String(value).trim() === '') {
      return `Preencha o campo obrigatório: ${field.label || 'sem nome'}.`
    }
  }
  return null
}

export { readModuleInstructions } from '@/lib/prontuario/module-config'
