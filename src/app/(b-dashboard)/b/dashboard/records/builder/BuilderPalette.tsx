'use client'

import {
  SortableContext,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { GripVertical } from 'lucide-react'
import { useDraggable } from '@dnd-kit/core'
import { useRef, useState } from 'react'
import type { ProntuarioModuleType } from '@/lib/actions/prontuario'
import { MODULE_TYPES } from './constants'
import type { RecordsBuilderState } from './useRecordsBuilderState'

function PaletteDraggable({
  id,
  children,
  onClick,
}: {
  id: string
  children: React.ReactNode
  onClick?: () => void
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id })
  const pointerStartRef = useRef<{ x: number; y: number } | null>(null)
  const suppressClickRef = useRef(false)

  function handlePointerDown(event: React.PointerEvent<HTMLButtonElement>) {
    pointerStartRef.current = { x: event.clientX, y: event.clientY }
    suppressClickRef.current = false
  }

  function handlePointerMove(event: React.PointerEvent<HTMLButtonElement>) {
    if (!pointerStartRef.current) return

    const distanceX = Math.abs(event.clientX - pointerStartRef.current.x)
    const distanceY = Math.abs(event.clientY - pointerStartRef.current.y)

    if (distanceX > 6 || distanceY > 6) {
      suppressClickRef.current = true
    }
  }

  function handlePointerUp() {
    pointerStartRef.current = null
  }

  function handleClick() {
    if (suppressClickRef.current) {
      suppressClickRef.current = false
      return
    }

    onClick?.()
  }

  return (
    <button
      ref={setNodeRef}
      type="button"
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onClick={handleClick}
      {...listeners}
      {...attributes}
      className={`flex w-full cursor-pointer items-start gap-3 rounded-xl px-3 py-3 text-left transition-colors hover:bg-surface-container-high active:cursor-grabbing sm:py-2.5 ${
        isDragging ? 'opacity-40' : ''
      }`}
    >
      {children}
    </button>
  )
}

function positionModuleItemId(moduleLocalId: string) {
  return `position-module-${moduleLocalId}`
}

function SortablePositionModuleRow({
  moduleLocalId,
  label,
  subtitle,
  color,
  icon: Icon,
  index,
  isSelected,
  onSelect,
}: {
  moduleLocalId: string
  label: string
  subtitle: string
  color?: string
  icon?: React.ElementType
  index: number
  isSelected: boolean
  onSelect: () => void
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: positionModuleItemId(moduleLocalId),
  })
  const pointerStartRef = useRef<{ x: number; y: number } | null>(null)
  const suppressClickRef = useRef(false)

  function handlePointerDown(event: React.PointerEvent<HTMLButtonElement>) {
    pointerStartRef.current = { x: event.clientX, y: event.clientY }
    suppressClickRef.current = false
  }

  function handlePointerMove(event: React.PointerEvent<HTMLButtonElement>) {
    if (!pointerStartRef.current) return

    const distanceX = Math.abs(event.clientX - pointerStartRef.current.x)
    const distanceY = Math.abs(event.clientY - pointerStartRef.current.y)

    if (distanceX > 6 || distanceY > 6) {
      suppressClickRef.current = true
    }
  }

  function handlePointerUp() {
    pointerStartRef.current = null
  }

  function handleClick() {
    if (suppressClickRef.current) {
      suppressClickRef.current = false
      return
    }

    onSelect()
  }

  return (
    <li
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.45 : 1,
      }}
    >
      <button
        type="button"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onClick={handleClick}
        {...attributes}
        {...listeners}
        className={`flex w-full cursor-grab items-center gap-2 rounded-xl border px-2.5 py-2 text-left transition-colors active:cursor-grabbing ${
          isSelected
            ? 'border-primary/40 bg-primary/5'
            : 'border-outline-variant/25 bg-surface-container-lowest/40 hover:bg-surface-container-high/50'
        }`}
      >
        <GripVertical className="h-4 w-4 shrink-0 text-outline" />
        <span className="text-[10px] font-bold text-outline">{index + 1}</span>
        {Icon ? <Icon className="h-4 w-4 shrink-0" style={{ color }} /> : null}
        <div className="min-w-0 flex-1">
          <p className="truncate text-xs font-semibold text-on-surface">{label}</p>
          <p className="text-[10px] text-on-surface-variant">{subtitle}</p>
        </div>
      </button>
    </li>
  )
}

export function BuilderPalette({ state }: { state: RecordsBuilderState }) {
  const [mode, setMode] = useState<'modules' | 'position'>('modules')
  const selectedModuleId =
    state.selection.type === 'field'
      ? state.selection.moduleLocalId
      : state.selection.type === 'module'
        ? state.selection.moduleLocalId
        : null
  const positionModuleIds = state.modules.map(mod => positionModuleItemId(mod._localId))

  return (
    <aside className="flex h-full w-full max-w-full flex-col border-r border-outline-variant/20 bg-surface pt-[env(safe-area-inset-top,0px)] lg:w-64 lg:max-w-none lg:pt-0 xl:w-72">
      <div className="border-b border-outline-variant/20 px-4 py-3">
        <p className="text-[10px] font-bold uppercase tracking-widest text-outline">Paleta</p>
        <p className="mt-0.5 text-xs text-on-surface-variant">
          {mode === 'modules'
            ? 'Clique em um módulo para adicionar ou arraste para a ficha'
            : 'Arraste os módulos para cima ou para baixo'}
        </p>
        <div className="mt-3 grid grid-cols-2 gap-1 rounded-xl bg-surface-container-high/50 p-1">
          <button
            type="button"
            onClick={() => setMode('modules')}
            className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              mode === 'modules'
                ? 'bg-primary text-on-primary'
                : 'text-on-surface-variant hover:bg-surface-container-high'
            }`}
          >
            Módulos
          </button>
          <button
            type="button"
            onClick={() => setMode('position')}
            className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
              mode === 'position'
                ? 'bg-primary text-on-primary'
                : 'text-on-surface-variant hover:bg-surface-container-high'
            }`}
          >
            Posição
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto overscroll-contain p-3">
        {mode === 'modules' ? (
          <ul className="space-y-1">
            {MODULE_TYPES.map(mt => {
              const Icon = mt.icon

              return (
                <li key={mt.value}>
                  <PaletteDraggable
                    id={`palette-module-${mt.value}`}
                    onClick={() => state.addModule(mt.value as ProntuarioModuleType)}
                  >
                    <div
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                      style={{ backgroundColor: mt.color + '22' }}
                    >
                      <Icon className="h-4 w-4" style={{ color: mt.color }} />
                    </div>

                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-on-surface">{mt.label}</p>
                      <p className="mt-0.5 text-[11px] leading-snug text-on-surface-variant">
                        {mt.desc}
                      </p>
                    </div>
                  </PaletteDraggable>
                </li>
              )
            })}
          </ul>
        ) : state.modules.length === 0 ? (
          <div className="rounded-xl border border-dashed border-outline-variant/25 px-3 py-4 text-center text-xs text-on-surface-variant">
            Adicione módulos primeiro para organizar a posição.
          </div>
        ) : (
          <SortableContext items={positionModuleIds} strategy={verticalListSortingStrategy}>
            <ol className="space-y-2">
              {state.modules.map((mod, index) => {
                const meta = MODULE_TYPES.find(mt => mt.value === mod.module_type)
                const label = mod.title?.trim() || meta?.label || 'Módulo'

                return (
                  <SortablePositionModuleRow
                    key={mod._localId}
                    moduleLocalId={mod._localId}
                    label={label}
                    subtitle={index === 0 ? 'Primeiro módulo' : `Posição ${index + 1}`}
                    color={meta?.color}
                    icon={meta?.icon}
                    index={index}
                    isSelected={selectedModuleId === mod._localId}
                    onSelect={() =>
                      state.setSelection({ type: 'module', moduleLocalId: mod._localId })
                    }
                  />
                )
              })}
            </ol>
          </SortableContext>
        )}
      </div>
    </aside>
  )
}
