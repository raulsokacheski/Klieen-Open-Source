import { createClientId } from '@/lib/client/create-client-id'
import type {
  ProntuarioModuleType,
  ProntuarioFieldType,
  SchemaModule,
  SchemaField,
} from '@/lib/actions/prontuario'

export type EditableField = {
  _localId: string
  id?: string
  label: string
  field_type: ProntuarioFieldType
  placeholder: string | null
  options: string[] | null
  is_required: boolean
  sort_order: number
  col_span: 1 | 2 | 3
}

export type EditableModule = {
  _localId: string
  id?: string
  module_type: ProntuarioModuleType
  title: string | null
  sort_order: number
  config: Record<string, unknown>
  fields: EditableField[]
}

export type BuilderSelection =
  | { type: 'schema' }
  | { type: 'module'; moduleLocalId: string }
  | { type: 'field'; moduleLocalId: string; fieldLocalId: string }

export type PaletteDragData =
  | { source: 'palette'; kind: 'module'; moduleType: ProntuarioModuleType }
  | { source: 'palette'; kind: 'field'; fieldType: ProntuarioFieldType }

export type ModulesPayload = Array<{
  id?: string
  module_type: ProntuarioModuleType
  title: string | null
  sort_order: number
  config?: Record<string, unknown>
  fields?: Array<{
    id?: string
    label: string
    field_type: ProntuarioFieldType
    placeholder: string | null
    options: string[] | null
    is_required: boolean
    sort_order: number
    col_span: 1 | 2 | 3
  }>
}>

export function makeModule(order: number, type: ProntuarioModuleType): EditableModule {
  return {
    _localId: createClientId(),
    module_type: type,
    title: null,
    sort_order: order,
    config: {},
    fields: [],
  }
}

export function makeField(order: number, fieldType: ProntuarioFieldType = 'text'): EditableField {
  return {
    _localId: createClientId(),
    label: '',
    field_type: fieldType,
    placeholder: null,
    options: null,
    is_required: false,
    sort_order: order,
    col_span: 3,
  }
}

export function fromSavedModule(m: SchemaModule): EditableModule {
  return {
    _localId: m.id,
    id: m.id,
    module_type: m.module_type,
    title: m.title,
    sort_order: m.sort_order,
    config: m.config,
    fields: m.fields.map((f: SchemaField) => ({
      ...f,
      _localId: f.id,
      col_span: (f.col_span ?? 3) as 1 | 2 | 3,
    })),
  }
}

export function modulesToPayload(modules: EditableModule[]): ModulesPayload {
  return modules.map((m, i) => ({
    id: m.id,
    module_type: m.module_type,
    title: m.title,
    sort_order: i,
    config: m.config,
    fields: m.fields.map((f, j) => ({
      id: f.id,
      label: f.label,
      field_type: f.field_type,
      placeholder: f.placeholder,
      options: f.options,
      is_required: f.is_required,
      sort_order: j,
      col_span: f.col_span,
    })),
  }))
}
