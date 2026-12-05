import type { ClinicalSpecialtyContext } from '../types/specialty-context'

/** Textos padrão reutilizados na declaração e nas configurações do negócio. */
export const DEFAULT_DECLARATION_TITLE = 'DECLARAÇÃO E COMPARECIMENTO'

export const DEFAULT_OPTOMETRIA_DECLARATION_TEXT = `Declaro, para os devidos fins, que o(a) paciente identificado(a) acima foi submetido(a) a exame de refração e avaliação optométrica, recebendo orientações quanto à necessidade e ao uso de correção óptica, quando aplicável.`

export const DEFAULT_OPTOMETRIA_ATTENDANCE_TEXT = `Declaro, ainda, que o(a) paciente compareceu a este consultório na data e local indicados abaixo, para fins de atendimento e avaliação da visão.`

export const DEFAULT_OFTALMOLOGIA_DECLARATION_TEXT = `Declaro, para os devidos fins, que o(a) paciente identificado(a) acima foi submetido(a) a exame oftalmológico e avaliação clínica ocular, recebendo orientações quanto ao diagnóstico e conduta, quando aplicável.`

export const DEFAULT_OFTALMOLOGIA_ATTENDANCE_TEXT = `Declaro, ainda, que o(a) paciente compareceu a este consultório na data e local indicados abaixo, para fins de atendimento oftalmológico.`

export const DEFAULT_PSICANALISE_DECLARATION_TEXT = `Declaro, para os devidos fins, que o(a) paciente identificado(a) acima esteve em sessão de atendimento psicanalítico nesta data, recebendo acompanhamento conforme demanda clínica apresentada.`

export const DEFAULT_PSICANALISE_ATTENDANCE_TEXT = `Declaro, ainda, que o(a) paciente compareceu a este consultório na data e local indicados abaixo, para fins de atendimento psicanalítico.`

export type SpecialtyDeclarationTexts = {
  title: string
  declarationText: string
  attendanceText: string
}

export const DEFAULT_DECLARATION_BY_SPECIALTY: Record<
  ClinicalSpecialtyContext,
  SpecialtyDeclarationTexts
> = {
  optometria: {
    title: DEFAULT_DECLARATION_TITLE,
    declarationText: DEFAULT_OPTOMETRIA_DECLARATION_TEXT,
    attendanceText: DEFAULT_OPTOMETRIA_ATTENDANCE_TEXT,
  },
  oftalmologia: {
    title: DEFAULT_DECLARATION_TITLE,
    declarationText: DEFAULT_OFTALMOLOGIA_DECLARATION_TEXT,
    attendanceText: DEFAULT_OFTALMOLOGIA_ATTENDANCE_TEXT,
  },
  psicanalise: {
    title: DEFAULT_DECLARATION_TITLE,
    declarationText: DEFAULT_PSICANALISE_DECLARATION_TEXT,
    attendanceText: DEFAULT_PSICANALISE_ATTENDANCE_TEXT,
  },
}

export function createDefaultDeclarationTextsForSpecialty(
  specialty: ClinicalSpecialtyContext,
): SpecialtyDeclarationTexts {
  return { ...DEFAULT_DECLARATION_BY_SPECIALTY[specialty] }
}

/** @deprecated Use createDefaultDeclarationTextsForSpecialty('optometria') */
export const createDefaultDeclarationTexts = (): SpecialtyDeclarationTexts =>
  createDefaultDeclarationTextsForSpecialty('optometria')

/** Termo de prescrição óptica sob responsabilidade do paciente (variante da declaração). */
export const DEFAULT_OPTICAL_RESPONSIBILITY_TITLE =
  'DECLARAÇÃO DE PRESCRIÇÃO ÓPTICA SOB RESPONSABILIDADE'

export const DEFAULT_OPTICAL_RESPONSIBILITY_TEXT = `Após avaliação optométrica completa, fui devidamente informado(a) que não é possível obter a acuidade visual desejada com o uso de óculos. Mesmo assim, solicito a prescrição por minha livre vontade, assumindo total e integral responsabilidade pelo uso e eventuais resultados, isentando o profissional e sua clínica de qualquer responsabilidade.`

export const OPTICAL_RESPONSIBILITY_TILE_LABEL = 'Termo de declaração de prescrição'
export const OPTICAL_RESPONSIBILITY_TIMELINE_LABEL = 'Termo de declaração de prescrição'

export function createDefaultOpticalResponsibilityTexts(): SpecialtyDeclarationTexts {
  return {
    title: DEFAULT_OPTICAL_RESPONSIBILITY_TITLE,
    declarationText: DEFAULT_OPTICAL_RESPONSIBILITY_TEXT,
    attendanceText: '',
  }
}
