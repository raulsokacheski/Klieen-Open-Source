import { PROFESSION_CATEGORIES } from '@/lib/constants/health-specialties'

export type ProfessionRegistryConfig = {
  /** Sigla do conselho (CRM, CROO, COREN…). */
  councilShort: string
  /** Rótulo do campo no formulário. */
  fieldLabel: string
  placeholder: string
  hint: string
}

const DEFAULT_GENERIC: ProfessionRegistryConfig = {
  councilShort: 'Registro',
  fieldLabel: 'Registro profissional',
  placeholder: 'Ex.: CRM/SP 123456 ou CROO/MG 12.345',
  hint: 'Informe o número do registro no conselho ou certificação da profissão, se houver.',
}

/** Padrão por categoria clínica (PROFESSION_CATEGORIES.id). */
const REGISTRY_BY_CATEGORY: Record<string, ProfessionRegistryConfig> = {
  visual: {
    councilShort: 'CROO',
    fieldLabel: 'Registro no CROO',
    placeholder: 'Ex.: CROO/SP 12.345',
    hint: 'Conselho Regional de Optometria e Óptica — registro do profissional de saúde visual.',
  },
  medicina: {
    councilShort: 'CRM',
    fieldLabel: 'Registro no CRM',
    placeholder: 'Ex.: CRM/SP 123456',
    hint: 'Conselho Regional de Medicina — número de inscrição do médico.',
  },
  enfermagem: {
    councilShort: 'COREN',
    fieldLabel: 'Registro no COREN',
    placeholder: 'Ex.: COREN/SP 123456',
    hint: 'Conselho Regional de Enfermagem.',
  },
  odontologia: {
    councilShort: 'CRO',
    fieldLabel: 'Registro no CRO',
    placeholder: 'Ex.: CRO/SP 12345',
    hint: 'Conselho Regional de Odontologia.',
  },
  saude_mental: {
    councilShort: 'CRP',
    fieldLabel: 'Registro no CRP',
    placeholder: 'Ex.: CRP/SP 06/123456',
    hint: 'Conselho Regional de Psicologia — ou conselho equivalente da profissão.',
  },
  reabilitacao: {
    councilShort: 'CREFITO',
    fieldLabel: 'Registro no CREFITO',
    placeholder: 'Ex.: CREFITO/SP 123456-F',
    hint: 'Conselho Regional de Fisioterapia e Terapia Ocupacional.',
  },
  nutricao_farmacia: {
    councilShort: 'CRN',
    fieldLabel: 'Registro no conselho',
    placeholder: 'Ex.: CRN/SP 12345 ou CRF/SP 12345',
    hint: 'CRN (nutricionista), CRF (farmácia) ou CFBM (biomedicina), conforme a profissão.',
  },
  estetica: {
    councilShort: 'Registro',
    fieldLabel: 'Registro ou certificação',
    placeholder: 'Ex.: CFBM/SP 12345 ou certificado profissional',
    hint: 'Conselho ou certificação aplicável à profissão (ex.: CFBM para biomédico esteta).',
  },
  outros_clinicos: {
    councilShort: 'Registro',
    fieldLabel: 'Registro profissional',
    placeholder: 'Ex.: CRESS/SP 12345',
    hint: 'Conselho ou certificação da profissão, quando houver.',
  },
}

/** Exceções por profissão (sobrescreve o padrão da categoria). */
const REGISTRY_BY_PROFESSION: Partial<Record<string, ProfessionRegistryConfig>> = {
  Oftalmologista: REGISTRY_BY_CATEGORY.medicina!,
  Optometrista: REGISTRY_BY_CATEGORY.visual!,
  'Técnico em Óptica': {
    councilShort: 'Registro',
    fieldLabel: 'Registro ou certificado',
    placeholder: 'Ex.: certificado técnico ou registro na ótica',
    hint: 'Certificação ou registro profissional na área óptica, se aplicável.',
  },
  'Técnico em Optometria': REGISTRY_BY_CATEGORY.visual!,
  Ortoptista: {
    councilShort: 'CREFITO',
    fieldLabel: 'Registro no CREFITO',
    placeholder: 'Ex.: CREFITO/SP 123456-F',
    hint: 'Ortoptistas costumam registrar-se no CREFITO.',
  },
  'Terapeuta ocupacional': REGISTRY_BY_CATEGORY.reabilitacao!,
  'Fonoaudiólogo(a)': {
    councilShort: 'CRFa',
    fieldLabel: 'Registro no CRFa',
    placeholder: 'Ex.: CRFa/SP 12345',
    hint: 'Conselho Regional de Fonoaudiologia.',
  },
  'Neuropsicólogo(a)': REGISTRY_BY_CATEGORY.saude_mental!,
  Psicanalista: {
    councilShort: 'CRP',
    fieldLabel: 'Registro no CRP',
    placeholder: 'Ex.: CRP/SP 06/123456',
    hint: 'Conselho Regional de Psicologia — ou registro em associação de psicanálise, quando aplicável.',
  },
  'Psicopedagogo(a)': {
    councilShort: 'Registro',
    fieldLabel: 'Registro ou certificação',
    placeholder: 'Ex.: registro profissional ou certificação',
    hint: 'Informe registro em conselho ou certificação, se houver.',
  },
  Fisioterapeuta: REGISTRY_BY_CATEGORY.reabilitacao!,
  'Personal trainer': {
    councilShort: 'CREF',
    fieldLabel: 'Registro no CREF',
    placeholder: 'Ex.: CREF 012345-G/SP',
    hint: 'Conselho Regional de Educação Física — registro do profissional de educação física.',
  },
  'Educador(a) físico(a) — clínico': {
    councilShort: 'CREF',
    fieldLabel: 'Registro no CREF',
    placeholder: 'Ex.: CREF 012345-G/SP',
    hint: 'Conselho Regional de Educação Física.',
  },
  Acupunturista: {
    councilShort: 'Registro',
    fieldLabel: 'Registro profissional',
    placeholder: 'Ex.: registro ou certificação em acupuntura',
    hint: 'Informe registro ou certificação reconhecida na área.',
  },
  Nutricionista: {
    councilShort: 'CRN',
    fieldLabel: 'Registro no CRN',
    placeholder: 'Ex.: CRN/SP 12345',
    hint: 'Conselho Regional de Nutricionistas.',
  },
  'Farmacêutico(a)': {
    councilShort: 'CRF',
    fieldLabel: 'Registro no CRF',
    placeholder: 'Ex.: CRF/SP 12345',
    hint: 'Conselho Regional de Farmácia.',
  },
  'Biomédico(a)': {
    councilShort: 'CFBM',
    fieldLabel: 'Registro no CFBM',
    placeholder: 'Ex.: CFBM 12345',
    hint: 'Conselho Federal de Biomedicina.',
  },
  'Biomédico(a) esteta': {
    councilShort: 'CFBM',
    fieldLabel: 'Registro no CFBM',
    placeholder: 'Ex.: CFBM 12345',
    hint: 'Conselho Federal de Biomedicina.',
  },
  Esteticista: {
    councilShort: 'Registro',
    fieldLabel: 'Registro ou certificação',
    placeholder: 'Ex.: certificado ou registro profissional',
    hint: 'Certificação ou registro profissional em estética, se houver.',
  },
  'Podólogo(a)': {
    councilShort: 'Registro',
    fieldLabel: 'Registro profissional',
    placeholder: 'Ex.: registro ou certificação em podologia',
    hint: 'Informe registro ou certificação reconhecida na área.',
  },
  'Assistente social': {
    councilShort: 'CRESS',
    fieldLabel: 'Registro no CRESS',
    placeholder: 'Ex.: CRESS/SP 12345',
    hint: 'Conselho Regional de Serviço Social.',
  },
  'Cirurgião(ã)-dentista': REGISTRY_BY_CATEGORY.odontologia!,
  Ortodontista: REGISTRY_BY_CATEGORY.odontologia!,
  Implantodontista: REGISTRY_BY_CATEGORY.odontologia!,
  Periodontista: REGISTRY_BY_CATEGORY.odontologia!,
  Odontopediatra: REGISTRY_BY_CATEGORY.odontologia!,
  Endodontista: REGISTRY_BY_CATEGORY.odontologia!,
  'Protesista dentário': REGISTRY_BY_CATEGORY.odontologia!,
}

/** Categorias sem conselho obrigatório — não exibe o campo. */
const CATEGORIES_WITHOUT_REGISTRY = new Set(['gestao_clinica'])

const professionToCategoryId = new Map<string, string>()
for (const cat of PROFESSION_CATEGORIES) {
  for (const p of cat.professions) {
    professionToCategoryId.set(p, cat.id)
  }
}

/**
 * Configuração do campo de registro para a profissão escolhida.
 * Retorna `null` quando não há profissão ou a categoria não exige conselho (ex.: recepção).
 */
export function getProfessionRegistryConfig(
  profession: string | null | undefined,
): ProfessionRegistryConfig | null {
  const p = (profession ?? '').trim()
  if (!p) return null

  const override = REGISTRY_BY_PROFESSION[p]
  if (override) return override

  const categoryId = professionToCategoryId.get(p)
  if (categoryId) {
    if (CATEGORIES_WITHOUT_REGISTRY.has(categoryId)) return null
    return REGISTRY_BY_CATEGORY[categoryId] ?? DEFAULT_GENERIC
  }

  // Profissão livre (“Outra”)
  return DEFAULT_GENERIC
}

export const PROFESSIONAL_REGISTRY_MAX_LENGTH = 48

/** Letras, números e separadores comuns em registros de conselho (CRM, CROO, COREN…). */
const REGISTRY_ALLOWED_PATTERN = /^[\w\s./\-(),:]+$/u

export function professionalRegistryValidationError(): string {
  return `Registro profissional inválido. Use até ${PROFESSIONAL_REGISTRY_MAX_LENGTH} caracteres (letras, números, /, -, ., :, parênteses).`
}

/** Normaliza e valida o valor enviado no formulário. */
export function normalizeProfessionalRegistry(raw: string | null | undefined): string | null {
  const t = (raw ?? '').trim()
  if (!t) return null
  if (t.length > PROFESSIONAL_REGISTRY_MAX_LENGTH) return null
  if (!REGISTRY_ALLOWED_PATTERN.test(t)) return null
  return t
}
