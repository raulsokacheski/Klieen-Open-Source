import type { PaperSize } from './types/prescription'

/**
 * Tipos manuais das tabelas clinical_* (migrations 334–336).
 * Não há `supabase gen types` no projeto — manter alinhado ao schema remoto DEV.
 * Tipos gerados legados (se houver): manter fora do app path; preferir tipos manuais alinhados a `db/migrations`.
 */
import type {
  ClinicalDocumentType,
  ClinicalReceiptIssuerMode,
  ClinicalSpecialtyContext,
} from './types/specialty-context'
import type { SpecialtyDeclarationTexts } from './defaults/declaration-defaults'

export type ClinicalDocumentSettingsRow = {
  business_id: string
  receipt_issuer_mode: ClinicalReceiptIssuerMode
  default_paper_size: PaperSize
  optometria_declaration_title: string
  optometria_declaration_body: string
  optometria_declaration_attendance: string
  oftalmologia_declaration_title: string
  oftalmologia_declaration_body: string
  oftalmologia_declaration_attendance: string
  psicanalise_declaration_title: string
  psicanalise_declaration_body: string
  psicanalise_declaration_attendance: string
  created_at: string
  updated_at: string
}

export type ClinicalDocumentSettingsInput = {
  receiptIssuerMode: ClinicalReceiptIssuerMode
  defaultPaperSize: PaperSize
  optometria: SpecialtyDeclarationTexts
  oftalmologia: SpecialtyDeclarationTexts
  psicanalise: SpecialtyDeclarationTexts
}

export type ClinicalFichaRecordRow = {
  id: string
  business_id: string
  business_patient_id: string
  professional_id: string
  booking_id: string | null
  schema_id: string | null
  schema_name: string | null
  specialty_context: ClinicalSpecialtyContext
  payload_enc: Record<string, unknown>
  rendered_html_enc: string | null
  finalized_at: string | null
  parent_id: string | null
  created_by: string | null
  created_at: string
  updated_at: string
}

export type ClinicalDocumentRow = {
  id: string
  business_id: string
  business_patient_id: string
  professional_id: string
  booking_id: string | null
  document_type: ClinicalDocumentType
  source_ficha_id: string | null
  payload_enc: Record<string, unknown>
  rendered_html_enc: string | null
  finalized_at: string | null
  parent_id: string | null
  created_by: string | null
  created_at: string
  updated_at: string
}

export type SaveClinicalFichaInput = {
  id?: string
  schemaId: string
  businessPatientId?: string | null
  professionalId: string
  bookingId?: string | null
  /** Fallback quando business_patient_id ainda não está no agendamento. */
  patientPhone?: string | null
  patientName?: string | null
  specialtyContext: ClinicalSpecialtyContext
  payload: Record<string, unknown>
  renderedHtml?: string | null
  finalized?: boolean
  parentId?: string | null
  /** Autosave de rascunho: não gera receita/termo/declaração no mesmo request. */
  skipDerivedDocs?: boolean
}

export type CreateClinicalFichaAddendumInput = {
  parentId: string
  reason: string
  payload: Record<string, unknown>
  renderedHtml: string
}

export type CreateClinicalPrescriptionAddendumInput = {
  parentId: string
  reason: string
  payload: Record<string, unknown>
  renderedHtml: string
}

export type SaveClinicalDocumentInput = {
  id?: string
  businessPatientId: string
  professionalId: string
  bookingId?: string | null
  documentType: ClinicalDocumentType
  sourceFichaId?: string | null
  payload: Record<string, unknown>
  renderedHtml?: string | null
  finalized?: boolean
  parentId?: string | null
}
