import { resolvePublicAssetUrl } from '@/lib/clinical-documents/pdf/resolve-public-asset-url'
import type { DocumentHeader } from '../types/prescription'

type BusinessRow = {
  name: string
  phone: string | null
  avatar_url: string | null
  cnpj: string | null
}

/** Mapeia dados do negócio para cabeçalho clínico (marca clínica). */
export function mapBusinessToClinicReceiptHeader(business: BusinessRow): DocumentHeader {
  return {
    logoUrl: resolvePublicAssetUrl(business.avatar_url?.trim() ?? ''),
    professionalName: business.name.trim(),
    professionalTitle: '',
    registration: '',
    phone: business.phone?.trim() ?? '',
  }
}

export const CLINIC_HEADER_SELECT = 'id, name, phone, avatar_url, cnpj'
