/**
 * Listas para profissão e áreas de atuação (cadastro e busca).
 * Valores estáveis gravados no banco.
 */

export const SPECIALTY_AREAS = [
  'Consulta de Rotina',
  'Optometria clínica',
  'Refracção e prescrição',
  'Lentes de contato',
  'Baixa visão',
  'Visão em crianças',
  'Pré e pós-operatório (cirurgia refrativa)',
  'Ortóptica e terapia visual',
  'Adaptação e consultoria em óculos',
  'Saúde ocupacional visual',
  'Exames de vista para habilitação (CNH etc.)',
] as const

/** Categoria de profissões para o seletor agrupado (cadastro e busca). */
export type ProfessionCategory = {
  id: string
  label: string
  professions: readonly string[]
}

export const PROFESSION_CATEGORIES: readonly ProfessionCategory[] = [
  {
    id: 'visual',
    label: 'Saúde visual e oftalmologia',
    professions: [
      'Optometrista',
      'Oftalmologista',
      'Técnico em Óptica',
      'Técnico em Optometria',
      'Ortoptista',
      'Consultor em adaptação de lentes',
      'Atendente técnico em ótica',
      'Instrumentador oftalmológico',
    ],
  },
  {
    id: 'medicina',
    label: 'Medicina e especialidades',
    professions: [
      'Médico(a) clínico geral',
      'Dermatologista',
      'Cardiologista',
      'Ginecologista e obstetra',
      'Pediatra',
      'Ortopedista',
      'Neurologista',
      'Psiquiatra',
      'Anestesiologista',
      'Endocrinologista',
      'Otorrinolaringologista',
      'Urologista',
      'Geriatra',
      'Mastologista',
      'Reumatologista',
      'Pneumologista',
      'Gastroenterologista',
      'Medicina do trabalho',
      'Cirurgião geral',
      'Angiologista',
    ],
  },
  {
    id: 'enfermagem',
    label: 'Enfermagem',
    professions: [
      'Enfermeiro(a)',
      'Técnico(a) de enfermagem',
      'Auxiliar de enfermagem',
    ],
  },
  {
    id: 'odontologia',
    label: 'Odontologia',
    professions: [
      'Cirurgião(ã)-dentista',
      'Ortodontista',
      'Implantodontista',
      'Periodontista',
      'Odontopediatra',
      'Endodontista',
      'Protesista dentário',
    ],
  },
  {
    id: 'saude_mental',
    label: 'Psicologia e saúde mental',
    professions: [
      'Psicólogo(a)',
      'Psicanalista',
      'Psicopedagogo(a)',
      'Terapeuta ocupacional',
      'Fonoaudiólogo(a)',
      'Neuropsicólogo(a)',
    ],
  },
  {
    id: 'reabilitacao',
    label: 'Fisioterapia e reabilitação',
    professions: [
      'Fisioterapeuta',
      'Personal trainer',
      'Quiropraxista',
      'Acupunturista',
      'Educador(a) físico(a) — clínico',
    ],
  },
  {
    id: 'nutricao_farmacia',
    label: 'Nutrição e farmácia',
    professions: [
      'Nutricionista',
      'Farmacêutico(a)',
      'Biomédico(a)',
    ],
  },
  {
    id: 'estetica',
    label: 'Estética e bem-estar',
    professions: [
      'Esteticista',
      'Biomédico(a) esteta',
      'Massoterapeuta',
      'Podólogo(a)',
    ],
  },
  {
    id: 'outros_clinicos',
    label: 'Outros profissionais da saúde',
    professions: [
      'Assistente social',
      'Cuidador(a) de idosos',
      'Técnico(a) em radiologia',
      'Técnico(a) em laboratório',
      'Instrumentador(a) cirúrgico(a)',
    ],
  },
  {
    id: 'gestao_clinica',
    label: 'Gestão e atendimento clínico',
    professions: [
      'Recepcionista clínico(a)',
      'Secretário(a) de saúde',
      'Gestor(a) de clínica',
      'Coordenador(a) de equipe multiprofissional',
    ],
  },
] as const

/** Lista plana (ordem das categorias) — valores gravados no banco. */
export const SPECIALTY_PROFESSIONS = PROFESSION_CATEGORIES.flatMap(
  (c) => c.professions,
) as readonly string[]

/** Normaliza texto para busca (sem acentos, minúsculas). */
export function normalizeProfessionSearch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .trim()
}

/** Filtra categorias/profissões por termo de busca. */
export function filterProfessionCategories(
  query: string,
): ProfessionCategory[] {
  const q = normalizeProfessionSearch(query)
  if (!q) return [...PROFESSION_CATEGORIES]

  return PROFESSION_CATEGORIES.map((cat) => ({
    ...cat,
    professions: cat.professions.filter((p) =>
      normalizeProfessionSearch(p).includes(q),
    ),
  })).filter((cat) => cat.professions.length > 0)
}

/**
 * Áreas sugeridas por profissão (listas da própria SPECIALTY_AREAS).
 * Profissão “Outra” ou vazia: todas as áreas aparecem como opções.
 * Profissões sem mapeamento explícito recebem SPECIALTY_AREAS completa.
 */
export const PRACTICE_AREAS_BY_PROFESSION: Partial<Record<string, readonly string[]>> = {
  Optometrista: SPECIALTY_AREAS.filter(
    (a) => a !== 'Pré e pós-operatório (cirurgia refrativa)',
  ),
  Oftalmologista: [
    'Consulta de Rotina',
    'Optometria clínica',
    'Refracção e prescrição',
    'Lentes de contato',
    'Baixa visão',
    'Visão em crianças',
    'Pré e pós-operatório (cirurgia refrativa)',
    'Ortóptica e terapia visual',
    'Saúde ocupacional visual',
    'Exames de vista para habilitação (CNH etc.)',
  ],
  'Técnico em Óptica': [
    'Consulta de Rotina',
    'Adaptação e consultoria em óculos',
    'Lentes de contato',
  ],
  'Técnico em Optometria': [
    'Consulta de Rotina',
    'Optometria clínica',
    'Refracção e prescrição',
    'Lentes de contato',
    'Baixa visão',
    'Visão em crianças',
    'Ortóptica e terapia visual',
    'Saúde ocupacional visual',
    'Exames de vista para habilitação (CNH etc.)',
  ],
  Ortoptista: [
    'Consulta de Rotina',
    'Ortóptica e terapia visual',
    'Visão em crianças',
    'Baixa visão',
    'Optometria clínica',
  ],
  'Consultor em adaptação de lentes': [
    'Consulta de Rotina',
    'Adaptação e consultoria em óculos',
    'Lentes de contato',
  ],
  'Atendente técnico em ótica': [
    'Consulta de Rotina',
    'Adaptação e consultoria em óculos',
    'Exames de vista para habilitação (CNH etc.)',
  ],
}

/** Valor interno do <select> para “digitar manualmente”. */
export const PRESET_SELECT_OTHER = '__other__'

const _allProfessions = [...SPECIALTY_PROFESSIONS]
const _allAreas = [...SPECIALTY_AREAS]

export const PRESET_PROFESSION_VALUES = new Set<string>(_allProfessions)
export const PRESET_AREA_VALUES = new Set<string>(_allAreas)

/** Lista de áreas-preset exibidas conforme a profissão resolvida (texto gravado no banco). */
export function getPracticeAreasForProfession(profession: string | null | undefined): readonly string[] {
  const p = (profession ?? '').trim()
  if (!p) return SPECIALTY_AREAS
  if (PRESET_PROFESSION_VALUES.has(p)) {
    return PRACTICE_AREAS_BY_PROFESSION[p] ?? SPECIALTY_AREAS
  }
  return SPECIALTY_AREAS
}

export function isPresetProfession(value: string | null | undefined): boolean {
  const v = (value ?? '').trim()
  return v.length > 0 && PRESET_PROFESSION_VALUES.has(v)
}

export function isPresetArea(value: string | null | undefined): boolean {
  const v = (value ?? '').trim()
  return v.length > 0 && PRESET_AREA_VALUES.has(v)
}

export function parseProfessionChoice(stored: string | null | undefined): {
  choice: '' | typeof PRESET_SELECT_OTHER | string
  custom: string
} {
  const v = (stored ?? '').trim()
  if (!v) return { choice: '', custom: '' }
  if (PRESET_PROFESSION_VALUES.has(v)) return { choice: v, custom: '' }
  return { choice: PRESET_SELECT_OTHER, custom: v }
}
