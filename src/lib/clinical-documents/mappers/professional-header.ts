import { resolvePublicAssetUrl } from '@/lib/clinical-documents/pdf/resolve-public-asset-url'
import type { DocumentHeader } from '../types/prescription'

type ProfessionalPrivateContact = {
  phone?: string | null
  prescription_phone?: string | null
}

type ProfessionalRow = {
  name: string
  profession: string | null
  specialty: string | null
  avatar_url: string | null
  logo_url?: string | null
  professional_registry: string | null
  business_professional_private?:
    | ProfessionalPrivateContact
    | ProfessionalPrivateContact[]
    | null
}

function resolvePrescriptionPhone(
  priv: ProfessionalRow['business_professional_private'],
): string {
  if (!priv) return ''
  const row = Array.isArray(priv) ? priv[0] : priv
  return row?.prescription_phone?.trim() ?? ''
}

/** Mapeia cadastro do profissional para cabeçalho de documentos clínicos. */
export function mapProfessionalToDocumentHeader(
  professional: ProfessionalRow,
): DocumentHeader {
  const titleParts = [professional.profession, professional.specialty]
    .map(v => v?.trim())
    .filter(Boolean)

  const logoUrl = resolvePublicAssetUrl(
    professional.logo_url?.trim() || professional.avatar_url?.trim() || '',
  )

  return {
    logoUrl,
    professionalName: professional.name.trim(),
    professionalTitle: titleParts.join(' · '),
    registration: professional.professional_registry?.trim() ?? '',
    phone: resolvePrescriptionPhone(professional.business_professional_private),
  }
}

export const PROFESSIONAL_HEADER_SELECT =
  'id, name, profession, specialty, avatar_url, logo_url, professional_registry, business_professional_private(phone, prescription_phone)'
