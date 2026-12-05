'use client'

import { useState } from 'react'
import { Copy, Plus, Trash2, X } from 'lucide-react'
import {
  COL_LABELS,
  FIELD_TYPES,
  inputClass,
  labelClass,
} from './constants'
import type { RecordsBuilderState } from './useRecordsBuilderState'
import { readModuleInstructions } from '@/lib/prontuario/module-config'

export function CustomFormModuleInspector({
  state,
  moduleLocalId,
}: {
  state: RecordsBuilderState
  moduleLocalId: string
}) {
  const mod = state.modules.find(m => m._localId === moduleLocalId)
  if (!mod) return null

  const instructions = readModuleInstructions(mod.config)

  return (
    <div className="space-y-4 border-t border-outline-variant/15 pt-4">
      <p className="text-[10px] font-bold uppercase tracking-widest text-outline">Formulário</p>
      <div>
        <label className={labelClass}>Instruções para o profissional</label>
        <textarea
          value={instructions}
          onChange={e =>
            state.updateModule(moduleLocalId, {
              config: { ...mod.config, instructions: e.target.value.trim() || undefined },
            })
          }
          placeholder="Ex: Preencha com dados da consulta de hoje."
          className={`${inputClass} h-20 resize-none`}
          maxLength={500}
        />
        <p className="mt-1 text-[11px] text-on-surface-variant/80">
          Texto opcional exibido acima dos campos no atendimento.
        </p>
      </div>
      <p className="text-[11px] text-on-surface-variant">
        {mod.fields.length} campo{mod.fields.length !== 1 ? 's' : ''} · selecione um campo no
        canvas para editar tipo, largura e opções.
      </p>
    </div>
  )
}

export function CustomFormFieldInspector({
  state,
  moduleLocalId,
  fieldLocalId,
}: {
  state: RecordsBuilderState
  moduleLocalId: string
  fieldLocalId: string
}) {
  const mod = state.modules.find(m => m._localId === moduleLocalId)
  const field = mod?.fields.find(f => f._localId === fieldLocalId)
  const [optInput, setOptInput] = useState('')

  if (!mod || !field) return null

  function addOption() {
    if (!field) return
    const v = optInput.trim()
    if (!v) return
    const opts = field.options ?? []
    if (opts.includes(v)) return
    state.updateField(moduleLocalId, fieldLocalId, { options: [...opts, v] })
    setOptInput('')
  }

  function duplicateField() {
    state.duplicateField(moduleLocalId, fieldLocalId)
  }

  return (
    <div className="space-y-4">
      <div>
        <label className={labelClass}>Rótulo *</label>
        <input
          type="text"
          value={field.label}
          onChange={e =>
            state.updateField(moduleLocalId, fieldLocalId, { label: e.target.value })
          }
          placeholder="Ex: Pressão arterial"
          className={inputClass}
          maxLength={120}
          autoFocus
        />
      </div>

      <div>
        <label className={labelClass}>Largura na ficha</label>
        <div className="grid grid-cols-3 gap-1.5">
          {([1, 2, 3] as const).map(span => (
            <button
              key={span}
              type="button"
              onClick={() => state.updateField(moduleLocalId, fieldLocalId, { col_span: span })}
              className={`cursor-pointer rounded-xl border py-2.5 text-[10px] font-semibold transition-all ${
                field.col_span === span
                  ? 'border-primary/50 bg-primary/10 text-primary'
                  : 'border-outline-variant/30 text-outline hover:bg-surface-container-high'
              }`}
            >
              {COL_LABELS[span]}
            </button>
          ))}
        </div>
      </div>

      <div>
        <label className={labelClass}>Tipo</label>
        <div className="grid grid-cols-2 gap-1.5">
          {FIELD_TYPES.map(ft => {
            const Icon = ft.icon
            return (
              <button
                key={ft.value}
                type="button"
                onClick={() =>
                  state.updateField(moduleLocalId, fieldLocalId, {
                    field_type: ft.value,
                    options: ft.value === 'select' ? field.options ?? [] : null,
                    placeholder: ft.value === 'checkbox' || ft.value === 'select' ? null : field.placeholder,
                  })
                }
                className={`flex cursor-pointer flex-col items-center gap-1 rounded-xl border py-2 text-[10px] font-semibold ${
                  field.field_type === ft.value
                    ? 'border-primary/50 bg-primary/10 text-primary'
                    : 'border-outline-variant/30 text-on-surface-variant hover:bg-surface-container-high'
                }`}
              >
                <Icon className="h-4 w-4" />
                {ft.label}
              </button>
            )
          })}
        </div>
      </div>

      {field.field_type !== 'checkbox' && field.field_type !== 'select' && (
        <div>
          <label className={labelClass}>Placeholder</label>
          <input
            type="text"
            value={field.placeholder ?? ''}
            onChange={e =>
              state.updateField(moduleLocalId, fieldLocalId, {
                placeholder: e.target.value || null,
              })
            }
            placeholder="Texto de ajuda no campo"
            className={inputClass}
            maxLength={200}
          />
        </div>
      )}

      {field.field_type === 'select' && (
        <div>
          <label className={labelClass}>Opções de seleção</label>
          <div className="mb-2 flex gap-2">
            <input
              type="text"
              value={optInput}
              onChange={e => setOptInput(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  addOption()
                }
              }}
              placeholder="Nova opção..."
              className={inputClass}
            />
            <button
              type="button"
              onClick={addOption}
              className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-xl bg-primary text-on-primary hover:opacity-90"
              aria-label="Adicionar opção"
            >
              <Plus className="h-4 w-4" />
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(field.options ?? []).map(opt => (
              <span
                key={opt}
                className="inline-flex items-center gap-1 rounded-lg bg-primary/10 px-2 py-0.5 text-xs text-primary"
              >
                {opt}
                <button
                  type="button"
                  onClick={() =>
                    state.updateField(moduleLocalId, fieldLocalId, {
                      options: (field.options ?? []).filter(o => o !== opt),
                    })
                  }
                  className="cursor-pointer hover:text-error"
                  aria-label={`Remover ${opt}`}
                >
                  <X className="h-2.5 w-2.5" />
                </button>
              </span>
            ))}
            {(field.options ?? []).length === 0 && (
              <p className="text-xs italic text-on-surface-variant">Adicione ao menos uma opção.</p>
            )}
          </div>
        </div>
      )}

      <label className="flex cursor-pointer items-center gap-2">
        <button
          type="button"
          onClick={() =>
            state.updateField(moduleLocalId, fieldLocalId, { is_required: !field.is_required })
          }
          className={`relative inline-flex h-5 w-9 cursor-pointer items-center rounded-full transition-colors ${
            field.is_required ? 'bg-primary' : 'bg-outline-variant'
          }`}
        >
          <span
            className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
              field.is_required ? 'translate-x-4' : 'translate-x-0.5'
            }`}
          />
        </button>
        <span className="text-xs text-on-surface-variant">Obrigatório no atendimento</span>
      </label>

      <div className="flex flex-col gap-2 pt-1">
        <button
          type="button"
          onClick={duplicateField}
          className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-outline-variant/40 px-3 py-2.5 text-sm font-semibold text-on-surface hover:bg-surface-container-high"
        >
          <Copy className="h-4 w-4" />
          Duplicar campo
        </button>
        <button
          type="button"
          onClick={() => state.deleteField(moduleLocalId, fieldLocalId)}
          className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-error/30 px-3 py-2.5 text-sm font-semibold text-error hover:bg-error/8"
        >
          <Trash2 className="h-4 w-4" />
          Remover campo
        </button>
      </div>
    </div>
  )
}
