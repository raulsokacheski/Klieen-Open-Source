'use client'

import { useDroppable, type DragEndEvent } from '@dnd-kit/core'
import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Layers } from 'lucide-react'
import type { ProntuarioFieldType, ProntuarioModuleType } from '@/lib/actions/prontuario'
import { InsertDropSlot } from './InsertDropSlot'
import { ModuleCanvasBlock } from './ModuleCanvasBlock'
import type { RecordsBuilderState } from './useRecordsBuilderState'
import type { EditableModule } from './types'

function moduleSlotId(index: number) {
  return `module-slot-${index}`
}

function parsePositionModuleItemId(id: string): string | null {
  if (!id.startsWith('position-module-')) return null
  const moduleLocalId = id.slice('position-module-'.length)
  return moduleLocalId || null
}

function parseModuleSlotId(id: string): number | null {
  if (!id.startsWith('module-slot-')) return null
  const n = parseInt(id.replace('module-slot-', ''), 10)
  return Number.isFinite(n) ? n : null
}

function fieldSlotId(moduleLocalId: string, index: number) {
  return `field-slot-${moduleLocalId}|${index}`
}

function parseFieldSlotId(id: string): { moduleLocalId: string; index: number } | null {
  if (!id.startsWith('field-slot-')) return null
  const rest = id.slice('field-slot-'.length)
  const sep = rest.lastIndexOf('|')
  if (sep === -1) return null
  const moduleLocalId = rest.slice(0, sep)
  const index = parseInt(rest.slice(sep + 1), 10)
  if (!moduleLocalId || !Number.isFinite(index)) return null
  return { moduleLocalId, index }
}

function fieldItemId(moduleLocalId: string, fieldLocalId: string) {
  return `field-${moduleLocalId}|${fieldLocalId}`
}

function parseFieldItemId(id: string): { moduleLocalId: string; fieldLocalId: string } | null {
  if (!id.startsWith('field-') || id.startsWith('field-slot-')) return null
  const rest = id.slice('field-'.length)
  const sep = rest.indexOf('|')
  if (sep === -1) return null
  return { moduleLocalId: rest.slice(0, sep), fieldLocalId: rest.slice(sep + 1) }
}

function CanvasDropZone({ children }: { children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: 'canvas-modules' })
  return (
    <div
      ref={setNodeRef}
      className={`min-h-[200px] rounded-2xl transition-colors ${
        isOver ? 'bg-primary/5 ring-2 ring-dashed ring-primary/30' : ''
      }`}
    >
      {children}
    </div>
  )
}

function SortableModule({
  mod,
  state,
}: {
  mod: EditableModule
  state: RecordsBuilderState
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: `module-${mod._localId}` })

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.45 : 1,
  }

  const isSelected =
    state.selection.type === 'module' && state.selection.moduleLocalId === mod._localId
  const selectedFieldId =
    state.selection.type === 'field' && state.selection.moduleLocalId === mod._localId
      ? state.selection.fieldLocalId
      : null

  return (
    <div ref={setNodeRef} style={style}>
      <ModuleCanvasBlock
        mod={mod}
        isSelected={isSelected || !!selectedFieldId}
        onSelect={() => state.setSelection({ type: 'module', moduleLocalId: mod._localId })}
        onSelectField={fieldLocalId =>
          state.setSelection({ type: 'field', moduleLocalId: mod._localId, fieldLocalId })
        }
        selectedFieldId={selectedFieldId}
        sortableHandleProps={{ ...attributes, ...listeners }}
        fieldItemId={fieldLocalId => fieldItemId(mod._localId, fieldLocalId)}
        fieldSlotId={index => fieldSlotId(mod._localId, index)}
        onAddField={type => state.addField(mod._localId, type)}
      />
    </div>
  )
}

export function BuilderCanvas({ state }: { state: RecordsBuilderState }) {
  const moduleIds = state.modules.map(m => `module-${m._localId}`)

  return (
    <main
      className="flex min-h-0 flex-1 flex-col overflow-hidden bg-surface-container/40"
      onClick={() => state.setSelection({ type: 'schema' })}
    >
      <div className="shrink-0 border-b border-outline-variant/15 px-3 py-2.5 sm:px-6 sm:py-3">
        <div className="mx-auto max-w-3xl overflow-hidden rounded-2xl border border-outline-variant/30 bg-surface-container-lowest shadow-ambient">
          <div style={{ height: 4, backgroundColor: state.color }} />
          <div className="border-b border-outline-variant/20 px-3 pb-2.5 pt-3 sm:px-6 sm:pb-3 sm:pt-4">
            <h2 className="text-base font-bold leading-tight text-on-surface sm:text-lg">
              {state.name || (
                <span className="font-normal italic text-on-surface-variant/40">
                  Nome da ficha
                </span>
              )}
            </h2>
            {state.description && (
              <p className="mt-1 text-sm leading-snug text-on-surface-variant">{state.description}</p>
            )}
          </div>
        </div>
      </div>
      <div className="flex-1 overflow-y-auto overscroll-contain px-3 py-3 sm:px-6 sm:py-4 [-webkit-overflow-scrolling:touch]">
        <div className="mx-auto max-w-3xl">
          <CanvasDropZone>
            {state.modules.length === 0 ? (
              <>
                <InsertDropSlot id={moduleSlotId(0)} label="Inserir módulo no início" />
                <div className="flex flex-col items-center justify-center gap-2 px-2 py-10 sm:py-12">
                  <Layers className="h-10 w-10 text-outline/40" />
                  <p className="text-center text-sm italic text-on-surface-variant">
                    <span className="lg:hidden">Toque em </span>
                    <span className="font-semibold not-italic text-on-surface">Paleta</span>
                    <span className="lg:hidden"> para adicionar um módulo</span>
                    <span className="hidden lg:inline">Arraste um módulo da paleta para a linha acima ou abaixo</span>
                  </p>
                </div>
              </>
            ) : (
              <SortableContext items={moduleIds} strategy={verticalListSortingStrategy}>
                <InsertDropSlot id={moduleSlotId(0)} label="Inserir módulo antes do primeiro" />
                {state.modules.map((mod, index) => (
                  <div key={mod._localId}>
                    <SortableModule mod={mod} state={state} />
                    <InsertDropSlot
                      id={moduleSlotId(index + 1)}
                      label={`Inserir módulo após ${mod.title || 'módulo'}`}
                    />
                  </div>
                ))}
              </SortableContext>
            )}
          </CanvasDropZone>
        </div>
      </div>
    </main>
  )
}

export function parsePaletteDragId(id: string):
  | { kind: 'module'; moduleType: ProntuarioModuleType }
  | { kind: 'field'; fieldType: ProntuarioFieldType }
  | null {
  if (id.startsWith('palette-module-')) {
    return { kind: 'module', moduleType: id.replace('palette-module-', '') as ProntuarioModuleType }
  }
  if (id.startsWith('palette-field-')) {
    return { kind: 'field', fieldType: id.replace('palette-field-', '') as ProntuarioFieldType }
  }
  return null
}

export { fieldSlotId, parseFieldSlotId, fieldItemId, parseFieldItemId, moduleSlotId, parseModuleSlotId }

export function handleBuilderDragEnd(
  event: DragEndEvent,
  state: RecordsBuilderState,
): void {
  const { active, over } = event
  if (!over) return

  const activeId = String(active.id)
  const overId = String(over.id)

  if (activeId.startsWith('palette-')) {
    const parsed = parsePaletteDragId(activeId)
    if (!parsed) return

    if (parsed.kind === 'module') {
      const slotIndex = parseModuleSlotId(overId)
      if (slotIndex !== null) {
        state.addModule(parsed.moduleType, slotIndex)
        return
      }
      if (overId.startsWith('module-')) {
        const overLocalId = overId.replace('module-', '')
        const idx = state.modules.findIndex(m => m._localId === overLocalId)
        if (idx >= 0) state.addModule(parsed.moduleType, idx)
        return
      }
      // Soltar sobre a área do canvas, slots de campo ou módulo existente → adiciona ao final
      if (
        overId === 'canvas-modules' ||
        overId.startsWith('field-') ||
        overId.startsWith('field-slot-')
      ) {
        state.addModule(parsed.moduleType)
      }
      return
    }

    if (parsed.kind === 'field') {
      const fieldSlot = parseFieldSlotId(overId)
      if (fieldSlot) {
        state.addField(fieldSlot.moduleLocalId, parsed.fieldType, fieldSlot.index)
        return
      }
      const overField = parseFieldItemId(overId)
      if (overField) {
        const mod = state.modules.find(m => m._localId === overField.moduleLocalId)
        const idx = mod?.fields.findIndex(f => f._localId === overField.fieldLocalId) ?? -1
        if (idx >= 0) state.addField(overField.moduleLocalId, parsed.fieldType, idx)
        return
      }
      const moduleId =
        state.selection.type === 'field'
          ? state.selection.moduleLocalId
          : state.selection.type === 'module'
            ? state.selection.moduleLocalId
            : null
      if (moduleId && state.canAddFieldsToSelection) {
        state.addField(moduleId, parsed.fieldType)
      }
    }
    return
  }

  const activePositionModuleId = parsePositionModuleItemId(activeId)
  if (activePositionModuleId) {
    const overPositionModuleId = parsePositionModuleItemId(overId)
    const overModuleId = overId.startsWith('module-') ? overId.replace('module-', '') : null
    const targetModuleId = overPositionModuleId ?? overModuleId
    if (!targetModuleId || targetModuleId === activePositionModuleId) return

    const oldIndex = state.modules.findIndex(m => m._localId === activePositionModuleId)
    const newIndex = state.modules.findIndex(m => m._localId === targetModuleId)
    if (oldIndex !== -1 && newIndex !== -1 && oldIndex !== newIndex) {
      state.reorderModulesByIndex(oldIndex, newIndex)
    }
    return
  }

  if (activeId.startsWith('module-')) {
    const activeLocalId = activeId.replace('module-', '')
    const slotIndex = parseModuleSlotId(overId)
    if (slotIndex !== null) {
      state.moveModuleToIndex(activeLocalId, slotIndex)
      return
    }
    if (overId.startsWith('module-')) {
      const overLocalId = overId.replace('module-', '')
      const oldIndex = state.modules.findIndex(m => m._localId === activeLocalId)
      const newIndex = state.modules.findIndex(m => m._localId === overLocalId)
      if (oldIndex !== -1 && newIndex !== -1 && oldIndex !== newIndex) {
        state.reorderModulesByIndex(oldIndex, newIndex)
      }
      return
    }
  }

  const activeField = parseFieldItemId(activeId)
  if (!activeField) return

  const fieldSlot = parseFieldSlotId(overId)
  if (fieldSlot && fieldSlot.moduleLocalId === activeField.moduleLocalId) {
    state.moveFieldToIndex(activeField.moduleLocalId, activeField.fieldLocalId, fieldSlot.index)
    return
  }

  const overField = parseFieldItemId(overId)
  if (overField && overField.moduleLocalId === activeField.moduleLocalId) {
    state.reorderFields(
      activeField.moduleLocalId,
      activeField.fieldLocalId,
      overField.fieldLocalId,
    )
  }
}
