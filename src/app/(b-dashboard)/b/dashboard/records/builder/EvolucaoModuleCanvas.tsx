'use client'

import { Plus } from 'lucide-react'
import { ModuleInstructionsBanner, prontuarioInputClass, prontuarioLabelClass } from '@/components/prontuario/prontuario-ui'
import { readModuleInstructions } from '@/lib/prontuario/module-config'
import type { EditableModule } from './types'

const previewTextarea =
  'w-full resize-none rounded-xl border border-outline-variant/30 bg-surface-container-high px-3 py-2.5 text-sm text-on-surface-variant/50 pointer-events-none'

export function EvolucaoModuleCanvas({ mod }: { mod: EditableModule }) {
  const instructions = readModuleInstructions(mod.config)

  return (
    <div className="space-y-3">
      {instructions ? <ModuleInstructionsBanner text={instructions} /> : null}
      <div className="rounded-xl border border-outline-variant/20 bg-surface-container-high/60 px-3 py-2.5">
        <p className="mb-1 text-[10px] font-medium text-outline">Sessão 08 abr. 2026</p>
        <p className="text-xs italic text-on-surface-variant">
          Paciente apresentou melhora significativa…
        </p>
      </div>
      <div>
        <label className={prontuarioLabelClass}>Data da sessão</label>
        <input type="date" disabled className={prontuarioInputClass} />
      </div>
      <div className={previewTextarea} style={{ minHeight: 72 }}>
        <span className="text-xs italic text-on-surface-variant/60">
          Descreva a evolução clínica desta sessão…
        </span>
      </div>
      <div className="flex justify-end">
        <span className="inline-flex items-center gap-1 rounded-xl bg-primary/10 px-3 py-1.5 text-[10px] font-semibold text-primary">
          <Plus className="h-3 w-3" />
          Registrar evolução
        </span>
      </div>
      <p className="text-[10px] text-on-surface-variant/75">Uma entrada por sessão · data editável</p>
    </div>
  )
}
