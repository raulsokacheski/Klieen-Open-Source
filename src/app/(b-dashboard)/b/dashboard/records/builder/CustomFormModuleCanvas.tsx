'use client'

import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { ProntuarioFormField } from '@/components/prontuario/ProntuarioFormField'
import { readModuleInstructions } from '@/lib/prontuario/module-config'
import { FIELD_TYPES } from './constants'
import { InsertDropSlot } from './InsertDropSlot'
import type { EditableField, EditableModule } from './types'
import type { ProntuarioFieldType } from '@/lib/actions/prontuario'
import { getFieldColSpanClass } from '@/lib/prontuario/form-fields'

function SortableFieldCard({
  field,
  itemId,
  isSelected,
  onSelect,
}: {
  field: EditableField
  itemId: string
  isSelected: boolean
  onSelect: () => void
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: itemId })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.45 : 1,
  }

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`min-w-0 rounded-xl border p-3 transition-all ${getFieldColSpanClass(field.col_span)} ${
        isSelected
          ? 'border-primary/50 bg-primary/5 ring-1 ring-primary/30'
          : 'border-outline-variant/25 bg-surface-container-lowest/50 hover:border-outline-variant/50'
      }`}
      onClick={e => {
        e.stopPropagation()
        onSelect()
      }}
    >
      <div className="mb-2 flex items-center gap-1">
        <button
          type="button"
          {...attributes}
          {...listeners}
          className="cursor-grab touch-none rounded p-0.5 text-outline hover:text-on-surface active:cursor-grabbing"
          aria-label="Reordenar campo"
          onClick={e => e.stopPropagation()}
        />
        <span className="text-[9px] font-bold uppercase tracking-wide text-outline">
          {field.col_span === 3 ? 'Largura total' : field.col_span === 2 ? '2/3' : '1/3'}
        </span>
      </div>
      <ProntuarioFormField field={field} mode="preview" showTypeHint />
    </div>
  )
}

function FieldTypeQuickActions({
  onAddField,
  compact = false,
}: {
  onAddField: (type: ProntuarioFieldType) => void
  compact?: boolean
}) {
  return (
    <div
      className={`rounded-2xl border border-dashed border-outline-variant/35 bg-surface-container/20 px-4 ${
        compact ? 'py-4' : 'py-8'
      } text-center`}
    >
      <p className="text-sm font-semibold text-on-surface">
        {compact ? 'Adicionar outro campo' : 'Monte seu formulário'}
      </p>
      <p className="mt-1 text-xs leading-relaxed text-on-surface-variant">
        {compact
          ? 'Escolha o tipo do próximo campo ou arraste um item da paleta.'
          : 'Arraste um tipo de campo da paleta ou adicione um atalho abaixo.'}
      </p>
      <div className="mt-4 flex flex-wrap justify-center gap-2">
        {FIELD_TYPES.map(ft => {
          const Icon = ft.icon
          return (
            <button
              key={ft.value}
              type="button"
              onClick={e => {
                e.stopPropagation()
                onAddField(ft.value)
              }}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-outline-variant/40 bg-surface-container-lowest px-3 py-2 text-xs font-semibold text-on-surface transition-colors hover:border-primary/40 hover:bg-primary/5 hover:text-primary"
            >
              <Icon className="h-3.5 w-3.5" />
              {ft.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}

interface Props {
  mod: EditableModule
  selectedFieldId: string | null
  onSelectField: (fieldLocalId: string) => void
  onAddField: (type: ProntuarioFieldType) => void
  fieldItemId: (fieldLocalId: string) => string
  fieldSlotId: (index: number) => string
}

export function CustomFormModuleCanvas({
  mod,
  selectedFieldId,
  onSelectField,
  onAddField,
  fieldItemId,
  fieldSlotId,
}: Props) {
  const instructions = readModuleInstructions(mod.config)
  const sortableFieldIds = mod.fields.map(f => fieldItemId(f._localId))

  if (mod.fields.length === 0) {
    return (
      <div className="space-y-4">
        <InsertDropSlot id={fieldSlotId(0)} label="Inserir primeiro campo" />
        <FieldTypeQuickActions onAddField={onAddField} />
      </div>
    )
  }

  return (
    <div className="space-y-3">
      {instructions ? (
        <p className="rounded-xl border border-outline-variant/20 bg-surface-container-high/50 px-3 py-2 text-xs leading-relaxed text-on-surface-variant">
          {instructions}
        </p>
      ) : null}

      <SortableContext items={sortableFieldIds} strategy={verticalListSortingStrategy}>
        <InsertDropSlot id={fieldSlotId(0)} label="Inserir campo no início" />
        <div className="grid grid-cols-1 gap-1 sm:grid-cols-2 lg:grid-cols-3">
          {mod.fields.map((field, index) => (
            <div key={field._localId} className="contents">
              <SortableFieldCard
                field={field}
                itemId={fieldItemId(field._localId)}
                isSelected={selectedFieldId === field._localId}
                onSelect={() => onSelectField(field._localId)}
              />
              <div className="col-span-full">
                <InsertDropSlot id={fieldSlotId(index + 1)} label="Inserir campo aqui" />
              </div>
            </div>
          ))}
        </div>
      </SortableContext>

      <FieldTypeQuickActions onAddField={onAddField} compact />
    </div>
  )
}
