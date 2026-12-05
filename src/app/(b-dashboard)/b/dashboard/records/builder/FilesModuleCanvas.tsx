'use client'

import { FileText } from 'lucide-react'
import { ModuleInstructionsBanner } from '@/components/prontuario/prontuario-ui'
import { ProntuarioFilesDropzone } from '@/components/prontuario/ProntuarioFilesDropzone'
import { readModuleInstructions } from '@/lib/prontuario/module-config'
import type { EditableModule } from './types'

export function FilesModuleCanvas({ mod }: { mod: EditableModule }) {
  const instructions = readModuleInstructions(mod.config)

  return (
    <div className="space-y-3">
      {instructions ? <ModuleInstructionsBanner text={instructions} /> : null}
      <ProntuarioFilesDropzone preview />
      <div className="flex items-center gap-2 rounded-xl border border-outline-variant/20 bg-surface-container-high px-3 py-2">
        <FileText className="h-4 w-4 shrink-0 text-red-400" />
        <p className="truncate text-xs text-on-surface">exame-resultado.pdf</p>
      </div>
      <p className="text-[10px] text-on-surface-variant/75">
        Armazenados com segurança por paciente
      </p>
    </div>
  )
}
