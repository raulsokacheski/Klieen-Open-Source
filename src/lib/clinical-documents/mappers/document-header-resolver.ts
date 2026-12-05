import type { DocumentHeader } from '../types/prescription'
import type { ClinicalReceiptIssuerMode } from '../types/specialty-context'

export type DocumentIssuerMode = ClinicalReceiptIssuerMode

/** Resolve cabeçalho conforme marca clínica ou profissional. */
export function resolveDocumentHeader(
  mode: DocumentIssuerMode,
  professionalHeader: DocumentHeader,
  clinicHeader: DocumentHeader,
): DocumentHeader {
  if (mode === 'clinic') {
    return {
      logoUrl: clinicHeader.logoUrl,
      professionalName: clinicHeader.professionalName,
      professionalTitle: clinicHeader.professionalTitle,
      registration: '',
      phone: clinicHeader.phone,
      attendingProfessionalName: professionalHeader.professionalName,
      attendingRegistration: professionalHeader.registration,
    }
  }

  return {
    logoUrl: professionalHeader.logoUrl,
    professionalName: professionalHeader.professionalName,
    professionalTitle: professionalHeader.professionalTitle,
    registration: professionalHeader.registration,
    phone: professionalHeader.phone,
  }
}

export function resolveSignatureFromHeader(header: DocumentHeader): {
  name: string
  registration: string
} {
  const attendingName = header.attendingProfessionalName?.trim()
  if (attendingName) {
    return {
      name: attendingName,
      registration: header.attendingRegistration?.trim() ?? '',
    }
  }
  return {
    name: header.professionalName.trim(),
    registration: header.registration.trim(),
  }
}
