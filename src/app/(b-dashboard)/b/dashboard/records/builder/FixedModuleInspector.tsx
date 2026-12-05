'use client'

import { inputClass, labelClass } from './constants'
import type { RecordsBuilderState } from './useRecordsBuilderState'
import { readModuleInstructions } from '@/lib/prontuario/module-config'
import type { ProntuarioModuleType } from '@/lib/actions/prontuario'

const MODULE_HINTS: Partial<Record<ProntuarioModuleType, string>> = {
  personal_info: 'Campos fixos de identificação do paciente. Não é possível adicionar campos extras.',
  notes: 'O profissional adiciona anotações em linha do tempo durante o atendimento.',
  files: 'PDF até 5 MB; imagens são sempre recompactadas ao máximo em WebP no envio.',
  evolucao: 'Registros datados por sessão, com data editável no atendimento.',
}

export function FixedModuleInspector({
  state,
  moduleLocalId,
  moduleType,
}: {
  state: RecordsBuilderState
  moduleLocalId: string
  moduleType: ProntuarioModuleType
}) {
  const mod = state.modules.find(m => m._localId === moduleLocalId)
  if (!mod) return null

  const instructions = readModuleInstructions(mod.config)
  const hint = MODULE_HINTS[moduleType]

  return (
    <div className="space-y-4 border-t border-outline-variant/15 pt-4">
      <p className="text-[10px] font-bold uppercase tracking-widest text-outline">Módulo</p>
      {hint && (
        <p className="text-[11px] leading-relaxed text-on-surface-variant/85">{hint}</p>
      )}
      <div>
        <label className={labelClass}>Instruções para o profissional</label>
        <textarea
          value={instructions}
          onChange={e =>
            state.updateModule(moduleLocalId, {
              config: { ...mod.config, instructions: e.target.value.trim() || undefined },
            })
          }
          placeholder="Ex: Confira o CPF com o documento apresentado."
          className={`${inputClass} h-20 resize-none`}
          maxLength={500}
        />
        <p className="mt-1 text-[11px] text-on-surface-variant/80">
          Texto opcional exibido no topo do módulo durante o atendimento.
        </p>
      </div>
    </div>
  )
}
