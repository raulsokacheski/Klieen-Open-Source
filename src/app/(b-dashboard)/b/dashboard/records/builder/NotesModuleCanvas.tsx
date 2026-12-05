'use client'

import { Plus } from 'lucide-react'
import { ModuleInstructionsBanner } from '@/components/prontuario/prontuario-ui'
import { readModuleInstructions } from '@/lib/prontuario/module-config'
import type { EditableModule } from './types'

const previewInput =
  'w-full resize-none rounded-xl border border-outline-variant/30 bg-surface-container-high px-3 py-2.5 text-sm text-on-surface-variant/50 pointer-events-none'

export function NotesModuleCanvas({ mod }: { mod: EditableModule }) {
  const instructions = readModuleInstructions(mod.config)

  return (
    <div className="space-y-3">
      {instructions ? <ModuleInstructionsBanner text={instructions} /> : null}
      <div className="rounded-xl border border-outline-variant/20 bg-surface-container-high/60 px-3 py-2.5">
        <p className="mb-1 text-[10px] font-medium text-outline">08/04/2026, 14:30</p>
        <p className="text-xs italic text-on-surface-variant">
          Paciente relata melhora da visão de perto…
        </p>
      </div>
      <div className={previewInput} style={{ minHeight: 72 }}>
        <span className="text-xs italic text-on-surface-variant/60">
          Descreva achados clínicos, orientações ou observações…
        </span>
      </div>
      <div className="flex justify-end">
        <span className="inline-flex items-center gap-1 rounded-xl bg-primary/10 px-3 py-1.5 text-[10px] font-semibold text-primary">
          <Plus className="h-3 w-3" />
          Adicionar anotação
        </span>
      </div>
      <p className="text-[10px] text-on-surface-variant/75">Linha do tempo · entradas ilimitadas</p>
    </div>
  )
}
