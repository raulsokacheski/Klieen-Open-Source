'use client'

import { PersonalInfoForm } from '@/components/prontuario/PersonalInfoForm'
import { ModuleInstructionsBanner } from '@/components/prontuario/prontuario-ui'
import { readModuleInstructions } from '@/lib/prontuario/module-config'
import type { EditableModule } from './types'

export function PersonalInfoModuleCanvas({ mod }: { mod: EditableModule }) {
  const instructions = readModuleInstructions(mod.config)

  return (
    <div className="space-y-3">
      {instructions ? <ModuleInstructionsBanner text={instructions} /> : null}
      <PersonalInfoForm data={{}} mode="preview" />
      <p className="text-[10px] text-on-surface-variant/75">
        6 campos fixos · salvos por paciente no atendimento
      </p>
    </div>
  )
}
