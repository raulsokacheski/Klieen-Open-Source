import {
  User,
  StickyNote,
  Paperclip,
  FileText,
  Activity,
  Type,
  AlignLeft,
  Hash,
  Calendar,
  List,
  CheckSquare,
} from 'lucide-react'
import type { ProntuarioModuleType, ProntuarioFieldType } from '@/lib/actions/prontuario'

export const MODULE_TYPES: {
  value: ProntuarioModuleType
  label: string
  desc: string
  icon: React.ElementType
  color: string
  hasFields: boolean
}[] = [
  {
    value: 'personal_info',
    label: 'Informações pessoais',
    desc: 'Nome, data de nascimento, CPF, endereço e contato',
    icon: User,
    color: '#0077A8',
    hasFields: false,
  },
  {
    value: 'notes',
    label: 'Anotações clínicas',
    desc: 'Bloco de anotações de texto livre para o profissional',
    icon: StickyNote,
    color: '#2E7D32',
    hasFields: false,
  },
  {
    value: 'files',
    label: 'Arquivos',
    desc: 'PDF até 5 MB; imagens sempre recompactadas em WebP no upload',
    icon: Paperclip,
    color: '#6A1B9A',
    hasFields: false,
  },
  {
    value: 'custom_form',
    label: 'Formulário',
    desc: 'Campos personalizados com largura, validação e instruções para o profissional',
    icon: FileText,
    color: '#D84315',
    hasFields: true,
  },
  {
    value: 'evolucao',
    label: 'Evolução',
    desc: 'Registro de evolução clínica por consulta/sessão',
    icon: Activity,
    color: '#37474F',
    hasFields: false,
  },
]

export const FIELD_TYPES: {
  value: ProntuarioFieldType
  label: string
  icon: React.ElementType
}[] = [
  { value: 'text', label: 'Texto curto', icon: Type },
  { value: 'textarea', label: 'Texto longo', icon: AlignLeft },
  { value: 'number', label: 'Número', icon: Hash },
  { value: 'date', label: 'Data', icon: Calendar },
  { value: 'select', label: 'Seleção', icon: List },
  { value: 'checkbox', label: 'Sim / Não', icon: CheckSquare },
]

export const SCHEMA_COLORS = [
  '#005061', '#0077A8', '#00897B', '#2E7D32',
  '#6A1B9A', '#AD1457', '#D84315', '#F57F17',
  '#37474F', '#4527A0',
]

export const COL_LABELS: Record<1 | 2 | 3, string> = { 1: '1/3', 2: '2/3', 3: 'Completo' }

export const inputClass =
  'w-full px-3 py-2.5 rounded-xl bg-surface-container-high text-on-surface placeholder-on-surface-variant/40 focus:outline-none focus:ring-2 focus:ring-primary/40 focus:bg-surface-container-lowest transition text-sm'

export const labelClass =
  'block text-xs font-semibold text-on-surface-variant mb-1.5 uppercase tracking-wide'

export function moduleHasFields(type: ProntuarioModuleType): boolean {
  return MODULE_TYPES.find(m => m.value === type)?.hasFields ?? false
}
