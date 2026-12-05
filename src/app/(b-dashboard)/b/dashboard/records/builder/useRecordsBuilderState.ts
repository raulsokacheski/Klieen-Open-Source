'use client'

import { arrayMove } from '@dnd-kit/sortable'
import { useCallback, useMemo, useState } from 'react'
import type { ProntuarioFieldType, ProntuarioModuleType, ProntuarioSchema } from '@/lib/actions/prontuario'
import { moduleHasFields } from './constants'
import {
  type BuilderSelection,
  type EditableField,
  type EditableModule,
  fromSavedModule,
  makeField,
  makeModule,
  modulesToPayload,
} from './types'

export function useRecordsBuilderState(initial: ProntuarioSchema) {
  const [name, setName] = useState(initial.name)
  const [description, setDescription] = useState(initial.description ?? '')
  const [color, setColor] = useState(initial.color)
  const [modules, setModules] = useState<EditableModule[]>(() =>
    initial.modules.map(fromSavedModule),
  )
  const [selection, setSelection] = useState<BuilderSelection>({ type: 'schema' })
  const [dirty, setDirty] = useState(false)

  const markDirty = useCallback(() => setDirty(true), [])

  const selectedModule = useMemo(() => {
    if (selection.type === 'schema') return null
    const id = selection.type === 'module' ? selection.moduleLocalId : selection.moduleLocalId
    return modules.find(m => m._localId === id) ?? null
  }, [modules, selection])

  const selectedField = useMemo(() => {
    if (selection.type !== 'field') return null
    const mod = modules.find(m => m._localId === selection.moduleLocalId)
    return mod?.fields.find(f => f._localId === selection.fieldLocalId) ?? null
  }, [modules, selection])

  const addModule = useCallback(
    (type: ProntuarioModuleType, atIndex?: number) => {
      const m = makeModule(modules.length, type)
      setModules(prev => {
        const next = [...prev]
        const idx = atIndex ?? next.length
        next.splice(idx, 0, m)
        return next
      })
      setSelection({ type: 'module', moduleLocalId: m._localId })
      markDirty()
      return m._localId
    },
    [modules.length, markDirty],
  )

  const addField = useCallback(
    (moduleLocalId: string, fieldType: ProntuarioFieldType = 'text', atIndex?: number) => {
      let newFieldId = ''
      setModules(prev =>
        prev.map(mod => {
          if (mod._localId !== moduleLocalId) return mod
          const f = makeField(mod.fields.length, fieldType)
          newFieldId = f._localId
          const fields = [...mod.fields]
          fields.splice(atIndex ?? fields.length, 0, f)
          return { ...mod, fields }
        }),
      )
      if (newFieldId) {
        setSelection({ type: 'field', moduleLocalId, fieldLocalId: newFieldId })
      }
      markDirty()
    },
    [markDirty],
  )

  const updateModule = useCallback(
    (moduleLocalId: string, patch: Partial<EditableModule>) => {
      setModules(prev =>
        prev.map(m => (m._localId === moduleLocalId ? { ...m, ...patch } : m)),
      )
      markDirty()
    },
    [markDirty],
  )

  const updateField = useCallback(
    (moduleLocalId: string, fieldLocalId: string, patch: Partial<EditableField>) => {
      setModules(prev =>
        prev.map(m =>
          m._localId !== moduleLocalId
            ? m
            : {
                ...m,
                fields: m.fields.map(f =>
                  f._localId === fieldLocalId ? { ...f, ...patch } : f,
                ),
              },
        ),
      )
      markDirty()
    },
    [markDirty],
  )

  const deleteModule = useCallback(
    (moduleLocalId: string) => {
      setModules(prev => prev.filter(m => m._localId !== moduleLocalId))
      setSelection({ type: 'schema' })
      markDirty()
    },
    [markDirty],
  )

  const duplicateField = useCallback(
    (moduleLocalId: string, fieldLocalId: string) => {
      let newFieldId = ''
      setModules(prev =>
        prev.map(m => {
          if (m._localId !== moduleLocalId) return m
          const source = m.fields.find(f => f._localId === fieldLocalId)
          if (!source) return m
          const duplicated: EditableField = {
            ...makeField(m.fields.length, source.field_type),
            label: source.label ? `${source.label} (cópia)` : '',
            placeholder: source.placeholder,
            options: source.options ? [...source.options] : null,
            is_required: source.is_required,
            col_span: source.col_span,
          }
          newFieldId = duplicated._localId
          const idx = m.fields.findIndex(f => f._localId === fieldLocalId)
          const fields = [...m.fields]
          fields.splice(idx + 1, 0, duplicated)
          return { ...m, fields }
        }),
      )
      if (newFieldId) {
        setSelection({ type: 'field', moduleLocalId, fieldLocalId: newFieldId })
      }
      markDirty()
    },
    [markDirty],
  )

  const deleteField = useCallback(
    (moduleLocalId: string, fieldLocalId: string) => {
      setModules(prev =>
        prev.map(m =>
          m._localId !== moduleLocalId
            ? m
            : { ...m, fields: m.fields.filter(f => f._localId !== fieldLocalId) },
        ),
      )
      setSelection({ type: 'module', moduleLocalId })
      markDirty()
    },
    [markDirty],
  )

  const moveModuleToIndex = useCallback(
    (activeId: string, toIndex: number) => {
      setModules(prev => {
        const from = prev.findIndex(m => m._localId === activeId)
        if (from === -1) return prev
        let target = Math.max(0, Math.min(toIndex, prev.length))
        if (from < target) target -= 1
        if (from === target) return prev
        const next = [...prev]
        const [item] = next.splice(from, 1)
        next.splice(target, 0, item)
        return next
      })
      markDirty()
    },
    [markDirty],
  )

  const reorderModulesByIndex = useCallback(
    (oldIndex: number, newIndex: number) => {
      setModules(prev => {
        if (oldIndex < 0 || newIndex < 0 || oldIndex >= prev.length || newIndex >= prev.length) {
          return prev
        }
        return arrayMove(prev, oldIndex, newIndex)
      })
      markDirty()
    },
    [markDirty],
  )

  const moveFieldToIndex = useCallback(
    (moduleLocalId: string, fieldLocalId: string, toIndex: number) => {
      setModules(prev =>
        prev.map(m => {
          if (m._localId !== moduleLocalId) return m
          const from = m.fields.findIndex(f => f._localId === fieldLocalId)
          if (from === -1) return m
          let target = Math.max(0, Math.min(toIndex, m.fields.length))
          if (from < target) target -= 1
          if (from === target) return m
          const fields = [...m.fields]
          const [item] = fields.splice(from, 1)
          fields.splice(target, 0, item)
          return { ...m, fields }
        }),
      )
      markDirty()
    },
    [markDirty],
  )

  const reorderFieldsByIndex = useCallback(
    (moduleLocalId: string, oldIndex: number, newIndex: number) => {
      setModules(prev =>
        prev.map(m => {
          if (m._localId !== moduleLocalId) return m
          if (
            oldIndex < 0 ||
            newIndex < 0 ||
            oldIndex >= m.fields.length ||
            newIndex >= m.fields.length
          ) {
            return m
          }
          return { ...m, fields: arrayMove(m.fields, oldIndex, newIndex) }
        }),
      )
      markDirty()
    },
    [markDirty],
  )

  const reorderFields = useCallback(
    (moduleLocalId: string, activeFieldId: string, overFieldId: string) => {
      setModules(prev =>
        prev.map(m => {
          if (m._localId !== moduleLocalId) return m
          const oldIndex = m.fields.findIndex(f => f._localId === activeFieldId)
          const newIndex = m.fields.findIndex(f => f._localId === overFieldId)
          if (oldIndex === -1 || newIndex === -1 || oldIndex === newIndex) return m
          return { ...m, fields: arrayMove(m.fields, oldIndex, newIndex) }
        }),
      )
      markDirty()
    },
    [markDirty],
  )

  const canAddFieldsToSelection =
    selectedModule !== null && moduleHasFields(selectedModule.module_type)

  return {
    schemaId: initial.id,
    name,
    setName: (v: string) => {
      setName(v)
      markDirty()
    },
    description,
    setDescription: (v: string) => {
      setDescription(v)
      markDirty()
    },
    color,
    setColor: (v: string) => {
      setColor(v)
      markDirty()
    },
    modules,
    selection,
    setSelection,
    dirty,
    setDirty,
    selectedModule,
    selectedField,
    canAddFieldsToSelection,
    addModule,
    addField,
    updateModule,
    updateField,
    deleteModule,
    deleteField,
    moveModuleToIndex,
    reorderModulesByIndex,
    moveFieldToIndex,
    reorderFieldsByIndex,
    reorderFields,
    duplicateField,
    payload: modulesToPayload(modules),
  }
}

export type RecordsBuilderState = ReturnType<typeof useRecordsBuilderState>
