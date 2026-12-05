import {
  createDefaultDeclarationTextsForSpecialty,
  createDefaultOpticalResponsibilityTexts,
} from '../defaults/declaration-defaults'
import type { PaperSize } from './prescription'
import type { DocumentHeader } from './prescription'
import type { ClinicalSpecialtyContext } from './specialty-context'

export type DeclarationVariant = 'attendance' | 'optical_responsibility'

export type DeclarationPayload = {
  paperSize: PaperSize
  header: DocumentHeader
  patient: { fullName: string }
  title: string
  declarationText: string
  attendanceText: string
  footer: {
    city: string
    date: string
  }
  /** Default `attendance` for backwards compatibility with existing docs. */
  variant?: DeclarationVariant
  /** RG/CPF do solicitante — usado no termo de responsabilidade. */
  solicitanteDocument?: string
}

export function resolveDeclarationVariant(
  value: unknown,
): DeclarationVariant {
  if (value === 'optical_responsibility') return 'optical_responsibility'
  return 'attendance'
}

export function isOpticalResponsibilityDeclaration(
  payload: Pick<DeclarationPayload, 'variant'> | Record<string, unknown> | null | undefined,
): boolean {
  if (!payload || typeof payload !== 'object') return false
  return resolveDeclarationVariant(
    (payload as DeclarationPayload).variant,
  ) === 'optical_responsibility'
}

export const createEmptyDeclaration = (
  specialty: ClinicalSpecialtyContext = 'optometria',
): DeclarationPayload => {
  const texts = createDefaultDeclarationTextsForSpecialty(specialty)

  return {
    paperSize: 'a4',
    header: {
      logoUrl: '',
      professionalName: '',
      professionalTitle: '',
      registration: '',
      phone: '',
    },
    patient: { fullName: '' },
    title: texts.title,
    declarationText: texts.declarationText,
    attendanceText: texts.attendanceText,
    footer: {
      city: '',
      date: new Date().toISOString().slice(0, 10),
    },
    variant: 'attendance',
    solicitanteDocument: '',
  }
}

export const createEmptyOpticalResponsibilityTerm = (): DeclarationPayload => {
  const texts = createDefaultOpticalResponsibilityTexts()

  return {
    paperSize: 'a4',
    header: {
      logoUrl: '',
      professionalName: '',
      professionalTitle: '',
      registration: '',
      phone: '',
    },
    patient: { fullName: '' },
    title: texts.title,
    declarationText: texts.declarationText,
    attendanceText: '',
    footer: {
      city: '',
      date: new Date().toISOString().slice(0, 10),
    },
    variant: 'optical_responsibility',
    solicitanteDocument: '',
  }
}
