import type { ClinicalDocumentType } from './types/specialty-context'

/** Escopo de edição na UI — owner/prof = full; secretariado = ficha + decl/recibo (sem receita). */
export type ClinicalDocumentAccessMode = 'full' | 'secretariado' | 'readOnly'

/** Opções extras por tipo de documento (ex.: receita exige ficha clínica ativa/liberada). */
export type ClinicalDocumentAccessOptions = {
  canUseClinicalPrescription?: boolean
}

export function resolveClinicalDocumentAccessMode(
  isSecretariado: boolean,
  readOnly = false,
): ClinicalDocumentAccessMode {
  if (readOnly) return 'readOnly'
  if (isSecretariado) return 'secretariado'
  return 'full'
}

/** Ficha clínica (incl. custom): profissional full e secretariado no pré-atendimento. */
export function canEditClinicalFicha(mode: ClinicalDocumentAccessMode): boolean {
  return mode === 'full' || mode === 'secretariado'
}

function canAccessPrescriptionDocument(
  mode: ClinicalDocumentAccessMode,
  options?: ClinicalDocumentAccessOptions,
): boolean {
  if (mode !== 'full') return false
  return options?.canUseClinicalPrescription === true
}

export function canCreateClinicalDocumentType(
  mode: ClinicalDocumentAccessMode,
  documentType: ClinicalDocumentType,
  options?: ClinicalDocumentAccessOptions,
): boolean {
  if (mode === 'readOnly') return false
  if (documentType === 'prescription') {
    return canAccessPrescriptionDocument(mode, options)
  }
  if (mode === 'full' || mode === 'secretariado') return true
  return false
}

export function canEditClinicalDocumentType(
  mode: ClinicalDocumentAccessMode,
  documentType: ClinicalDocumentType,
  options?: ClinicalDocumentAccessOptions,
): boolean {
  if (mode === 'readOnly') return false
  if (documentType === 'prescription') {
    return canAccessPrescriptionDocument(mode, options)
  }
  if (mode === 'full' || mode === 'secretariado') return true
  return false
}

/** Encerrar atendimento: só profissional/owner (nunca secretariado). */
export function canEndAttendanceSession(mode: ClinicalDocumentAccessMode): boolean {
  return mode === 'full'
}
