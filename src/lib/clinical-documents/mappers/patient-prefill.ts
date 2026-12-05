import type { ClinicalRecordPayload } from '../types/clinical-record'
import type { DeclarationPayload } from '../types/declaration'
import type { PrescriptionPayload } from '../types/prescription'
import type { ReceiptPayload } from '../types/receipt'
import type { DocumentHeader } from '../types/prescription'
import type { PaperSize } from '../types/prescription'
import { formatPhoneMask } from '../format/prescription-format'
import {
  resolveDocumentHeader,
  type DocumentIssuerMode,
} from '../mappers/document-header-resolver'

export type ClinicalEditorPrefillContext = {
  professionalHeader: DocumentHeader
  clinicHeader: DocumentHeader
  clinicCity?: string
  defaultPaperSize: PaperSize
}

export type PatientPrefillInput = {
  fullName: string
  birthDate?: string | null
  phone?: string | null
  occupation?: string | null
  cpf?: string | null
  city?: string | null
}

export function applyPatientToClinicalRecord(
  payload: ClinicalRecordPayload,
  patient: PatientPrefillInput,
): ClinicalRecordPayload {
  return {
    ...payload,
    patient: {
      ...payload.patient,
      fullName: patient.fullName.trim(),
      birthDate: patient.birthDate?.slice(0, 10) ?? payload.patient.birthDate,
      phone: formatPhoneMask(
        patient.phone?.trim() ?? payload.patient.phone ?? "",
      ),
      occupation: patient.occupation?.trim() ?? payload.patient.occupation,
      cpf: patient.cpf?.trim() ?? payload.patient.cpf,
      city: patient.city?.trim() || payload.patient.city,
    },
  }
}

export function applyPatientName<T extends { patient: { fullName: string } }>(
  payload: T,
  fullName: string,
): T {
  return {
    ...payload,
    patient: { ...payload.patient, fullName: fullName.trim() },
  }
}

export function applyHeaderAndPaper<T extends { header: DocumentHeader; paperSize: PaperSize }>(
  payload: T,
  header: DocumentHeader,
  paperSize: PaperSize,
): T {
  return {
    ...payload,
    header: { ...header },
    paperSize,
  }
}

/** Preenche cidade do rodapé quando vazia (unidade do atendimento / clínica). */
export function applyFooterCity<T extends { footer: { city: string } }>(
  payload: T,
  city: string | null | undefined,
): T {
  const nextCity = city?.trim() ?? ''
  if (!nextCity || payload.footer.city.trim()) return payload
  return {
    ...payload,
    footer: { ...payload.footer, city: nextCity },
  }
}

/** Logo do profissional com fallback para a clínica (modo emissor profissional). */
export function resolveClinicalRecordLogoUrl(editor: ClinicalEditorPrefillContext): string {
  const clinicLogo = editor.clinicHeader.logoUrl.trim()
  const professionalLogo = editor.professionalHeader.logoUrl.trim()
  return professionalLogo || clinicLogo
}

/** Logo conforme marca do documento (clínica ou profissional+fallback). */
export function resolveHeaderLogoUrl(
  editor: ClinicalEditorPrefillContext,
  mode: DocumentIssuerMode = "professional",
): string {
  if (mode === "clinic") {
    return (
      editor.clinicHeader.logoUrl.trim() ||
      editor.professionalHeader.logoUrl.trim()
    );
  }
  return resolveClinicalRecordLogoUrl(editor);
}

/** Garante logo do cadastro no cabeçalho (receita, declaração, recibo, ficha). */
export function withCadastroLogo(
  header: DocumentHeader,
  editor: ClinicalEditorPrefillContext,
  mode: DocumentIssuerMode = "professional",
): DocumentHeader {
  const logoUrl = resolveHeaderLogoUrl(editor, mode);
  if (!logoUrl) return header;
  return { ...header, logoUrl };
}

/** Cabeçalho conforme marca do modelo + rodapé da clínica. */
export function applyClinicalRecordEditorPrefill(
  payload: ClinicalRecordPayload,
  editor: ClinicalEditorPrefillContext,
  documentIssuerMode: DocumentIssuerMode = 'professional',
): ClinicalRecordPayload {
  const clinicCity = editor.clinicCity?.trim() ?? ''
  const header = resolveDocumentHeader(
    documentIssuerMode,
    editor.professionalHeader,
    editor.clinicHeader,
  )
  return {
    ...payload,
    paperSize: editor.defaultPaperSize,
    header: {
      ...header,
      phone: formatPhoneMask(header.phone ?? ""),
      logoUrl:
        documentIssuerMode === 'clinic'
          ? editor.clinicHeader.logoUrl.trim() || header.logoUrl
          : resolveClinicalRecordLogoUrl(editor),
    },
    footer: {
      ...payload.footer,
      city: payload.footer.city.trim() || clinicCity,
    },
  }
}

export type DocumentPayload = PrescriptionPayload | DeclarationPayload | ReceiptPayload
