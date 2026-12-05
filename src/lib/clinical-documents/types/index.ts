export type { PaperSize, PrescriptionPayload, PrescriptionTable, DocumentHeader } from './prescription'
export { createEmptyPrescription, emptyEyeRow, isPaperSize } from './prescription'
export type { DeclarationPayload, DeclarationVariant } from './declaration'
export {
  createEmptyDeclaration,
  createEmptyOpticalResponsibilityTerm,
  isOpticalResponsibilityDeclaration,
  resolveDeclarationVariant,
} from './declaration'
export type { ReceiptPayload, ReceiptCopies } from './receipt'
export { createEmptyReceipt } from './receipt'
export type { ClinicalRecordPayload, ClinicalRecordSections } from './clinical-record'
export { createEmptyClinicalRecord } from './clinical-record'
export type { OphthalmicExamModule } from './ophthalmic-exam'
export {
  CLINICAL_SPECIALTY_CONTEXTS,
  type ClinicalSpecialtyContext,
  type ClinicalDocumentType,
  type ClinicalReceiptIssuerMode,
  isClinicalSpecialtyContext,
  isClinicalDocumentType,
  CLINICAL_SPECIALTY_LABELS,
  CLINICAL_DOCUMENT_TYPE_LABELS,
} from './specialty-context'
