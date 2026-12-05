'use client'

import { GripVertical } from 'lucide-react'
import type { EditableModule } from './types'
import { MODULE_TYPES } from './constants'
import { CustomFormModuleCanvas } from './CustomFormModuleCanvas'
import { FixedModuleCanvas, fixedModuleSubtitle } from './FixedModuleCanvas'
import type { ProntuarioFieldType } from '@/lib/actions/prontuario'

export function ModuleCanvasBlock({
  mod,
  isSelected,
  isOver,
  onSelect,
  onSelectField,
  selectedFieldId,
  sortableHandleProps,
  fieldItemId,
  fieldSlotId,
  onAddField,
}: {
  mod: EditableModule
  isSelected: boolean
  isOver?: boolean
  onSelect: () => void
  onSelectField: (fieldLocalId: string) => void
  selectedFieldId: string | null
  sortableHandleProps?: React.HTMLAttributes<HTMLButtonElement>
  fieldItemId: (fieldLocalId: string) => string
  fieldSlotId: (index: number) => string
  onAddField: (type: ProntuarioFieldType) => void
}) {
  const meta = MODULE_TYPES.find(mt => mt.value === mod.module_type)
  if (!meta) {
    return (
      <section className="mb-1 rounded-2xl border border-error/30 bg-error-container/10 px-4 py-3 text-sm text-error">
        Módulo desconhecido ({mod.module_type}). Remova e adicione novamente.
      </section>
    )
  }
  const Icon = meta.icon
  const isForm = mod.module_type === 'custom_form'
  const subtitle = isForm
    ? `${mod.fields.length} campo${mod.fields.length !== 1 ? 's' : ''}`
    : fixedModuleSubtitle(mod)

  return (
    <section
      className={`mb-1 rounded-2xl border transition-all ${
        isOver
          ? 'border-primary ring-2 ring-primary/20'
          : isSelected
            ? 'border-primary/50 ring-1 ring-primary/30'
            : 'border-outline-variant/25 hover:border-outline-variant/50'
      }`}
      onClick={e => {
        e.stopPropagation()
        onSelect()
      }}
    >
      <div className="flex items-center gap-2 border-b border-outline-variant/15 px-4 py-3 sm:px-6">
        {sortableHandleProps && (
          <button
            type="button"
            {...sortableHandleProps}
            className="cursor-grab touch-none rounded p-1 text-outline hover:text-on-surface active:cursor-grabbing"
            aria-label="Reordenar módulo"
            onClick={e => e.stopPropagation()}
          >
            <GripVertical className="h-4 w-4" aria-hidden />
          </button>
        )}
        <Icon className="h-4 w-4 shrink-0" style={{ color: meta.color }} />
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold uppercase tracking-widest" style={{ color: meta.color }}>
            {mod.title || meta.label}
          </p>
          {subtitle && (
            <p className="text-[10px] text-on-surface-variant">{subtitle}</p>
          )}
        </div>
      </div>
      <div className="px-4 py-4 sm:px-6">
        {isForm ? (
          <CustomFormModuleCanvas
            mod={mod}
            selectedFieldId={selectedFieldId}
            onSelectField={onSelectField}
            onAddField={onAddField}
            fieldItemId={fieldItemId}
            fieldSlotId={fieldSlotId}
          />
        ) : (
          <FixedModuleCanvas mod={mod} />
        )}
      </div>
    </section>
  )
}
