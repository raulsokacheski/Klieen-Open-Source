'use client'

import { Trash2 } from 'lucide-react'
import { inputClass, labelClass } from './constants'
import type { RecordsBuilderState } from './useRecordsBuilderState'
import { CustomFormFieldInspector, CustomFormModuleInspector } from './CustomFormFieldInspector'
import { FixedModuleInspector } from './FixedModuleInspector'

export function BuilderInspector({ state }: { state: RecordsBuilderState }) {
  const { selection, selectedModule, selectedField } = state

  return (
    <aside className="flex h-full w-full max-w-full flex-col border-l border-outline-variant/20 bg-surface pt-[env(safe-area-inset-top,0px)] lg:w-72 lg:max-w-none lg:pt-0 xl:w-80">
      <div className="border-b border-outline-variant/20 px-4 py-3">
        <p className="text-[10px] font-bold uppercase tracking-widest text-outline">Propriedades</p>
        <p className="mt-0.5 text-xs text-on-surface-variant">
          {selection.type === 'schema' && 'Ficha'}
          {selection.type === 'module' && 'Módulo'}
          {selection.type === 'field' && 'Campo do formulário'}
        </p>
      </div>
      <div className="flex-1 space-y-4 overflow-y-auto overscroll-contain p-4">
        {selection.type === 'schema' && (
          <p className="rounded-xl border border-outline-variant/20 bg-surface-container-high/30 px-3 py-2 text-[11px] leading-relaxed text-on-surface-variant/80">
            As propriedades da ficha ficam no cabeçalho. Selecione um módulo no canvas para editar
            título, instruções ou campos do formulário.
          </p>
        )}

        {selection.type === 'module' && selectedModule && (
          <>
            <div>
              <label className={labelClass}>Título do módulo (opcional)</label>
              <input
                type="text"
                value={selectedModule.title ?? ''}
                onChange={e =>
                  state.updateModule(selectedModule._localId, {
                    title: e.target.value || null,
                  })
                }
                placeholder={
                  selectedModule.module_type === 'custom_form'
                    ? 'Ex: Dados da consulta'
                    : undefined
                }
                className={inputClass}
                maxLength={80}
              />
            </div>
            {selectedModule.module_type === 'custom_form' ? (
              <CustomFormModuleInspector
                state={state}
                moduleLocalId={selectedModule._localId}
              />
            ) : (
              <FixedModuleInspector
                state={state}
                moduleLocalId={selectedModule._localId}
                moduleType={selectedModule.module_type}
              />
            )}
            <button
              type="button"
              onClick={() => state.deleteModule(selectedModule._localId)}
              className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-error/30 px-3 py-2.5 text-sm font-semibold text-error hover:bg-error/8"
            >
              <Trash2 className="h-4 w-4" />
              Remover módulo
            </button>
          </>
        )}

        {selection.type === 'field' && selectedModule && selectedField && (
          <CustomFormFieldInspector
            state={state}
            moduleLocalId={selectedModule._localId}
            fieldLocalId={selectedField._localId}
          />
        )}
      </div>
    </aside>
  )
}
