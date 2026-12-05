import type { NewSchemaTemplate } from './NewSchemaDialog'

/** Modelos de ficha de profissionais disponíveis para criação no negócio. */
export type ProfessionalFichaCatalogId = 'clinical_saude_ocular' | 'clinical_psicanalise'

export type ProfessionalFichaCatalogEntry = {
  id: ProfessionalFichaCatalogId
  template: Extract<NewSchemaTemplate, 'clinical_saude_ocular' | 'clinical_psicanalise'>
  name: string
  description: string
  highlights: string[]
  accentColor: string
}

export const PROFESSIONAL_FICHA_CATALOG: ProfessionalFichaCatalogEntry[] = [
  {
    id: 'clinical_saude_ocular',
    template: 'clinical_saude_ocular',
    name: 'Optometrista',
    description:
      'Ficha estruturada para optometristas e profissionais de saúde visual — acuidade, refração, exame oftálmico e prescrição.',
    highlights: [
      'Acuidade visual e refração',
      'Exame oftálmico configurável',
      'Receita, declaração, recibo e arquivos na consulta',
    ],
    accentColor: '#006B7D',
  },
  {
    id: 'clinical_psicanalise',
    template: 'clinical_psicanalise',
    name: 'Psicanálise',
    description:
      'Anamnese e registro psicanalítico — declaração, comparecimento e recibo na consulta.',
    highlights: [
      'Anamnese psicanalítica',
      'Declaração e comparecimento',
      'Recibo e arquivos na consulta',
    ],
    accentColor: '#5B4B8A',
  },
]

export function getProfessionalFichaCatalogEntry(
  id: string | null | undefined,
): ProfessionalFichaCatalogEntry | null {
  if (!id) return null
  return PROFESSIONAL_FICHA_CATALOG.find(e => e.id === id) ?? null
}

export function isProfessionalFichaCatalogId(
  value: string | null | undefined,
): value is ProfessionalFichaCatalogId {
  return getProfessionalFichaCatalogEntry(value) !== null
}
