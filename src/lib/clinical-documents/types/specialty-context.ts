export const CLINICAL_SPECIALTY_CONTEXTS = ['optometria', 'oftalmologia', 'psicanalise'] as const

export type ClinicalSpecialtyContext = (typeof CLINICAL_SPECIALTY_CONTEXTS)[number]

export type ClinicalDocumentType = 'prescription' | 'declaration' | 'receipt'

export type ClinicalReceiptIssuerMode = 'professional' | 'clinic'

export function isClinicalSpecialtyContext(value: unknown): value is ClinicalSpecialtyContext {
  return (
    typeof value === 'string' &&
    (CLINICAL_SPECIALTY_CONTEXTS as readonly string[]).includes(value)
  )
}

export function isClinicalDocumentType(value: unknown): value is ClinicalDocumentType {
  return value === 'prescription' || value === 'declaration' || value === 'receipt'
}

export const CLINICAL_SPECIALTY_LABELS: Record<ClinicalSpecialtyContext, string> = {
  optometria: 'Optometria',
  oftalmologia: 'Oftalmologia',
  psicanalise: 'Psicanálise',
}

export const CLINICAL_DOCUMENT_TYPE_LABELS: Record<ClinicalDocumentType, string> = {
  prescription: 'Receita',
  declaration: 'Declaração de Comparecimento',
  receipt: 'Recibo',
}
