'use client'

import type { EditableModule } from './types'
import { PersonalInfoModuleCanvas } from './PersonalInfoModuleCanvas'
import { NotesModuleCanvas } from './NotesModuleCanvas'
import { FilesModuleCanvas } from './FilesModuleCanvas'
import { EvolucaoModuleCanvas } from './EvolucaoModuleCanvas'

export function FixedModuleCanvas({ mod }: { mod: EditableModule }) {
  switch (mod.module_type) {
    case 'personal_info':
      return <PersonalInfoModuleCanvas mod={mod} />
    case 'notes':
      return <NotesModuleCanvas mod={mod} />
    case 'files':
      return <FilesModuleCanvas mod={mod} />
    case 'evolucao':
      return <EvolucaoModuleCanvas mod={mod} />
    default:
      return null
  }
}

export function fixedModuleSubtitle(mod: EditableModule): string | null {
  switch (mod.module_type) {
    case 'personal_info':
      return '6 campos fixos'
    case 'notes':
      return 'Linha do tempo'
    case 'files':
      return 'Upload de arquivos'
    case 'evolucao':
      return 'Por sessão'
    default:
      return null
  }
}
