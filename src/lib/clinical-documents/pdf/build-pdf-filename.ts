import type { PaperSize } from '@/lib/clinical-documents/types/prescription'
import {
  isOpticalResponsibilityDeclaration,
  type DeclarationPayload,
} from '@/lib/clinical-documents/types/declaration'
import type { ClinicalDocumentType } from '@/lib/clinical-documents/types/specialty-context'

/** Tipo curto no nome do arquivo: ficha, rx, termo, recibo… */
export type ClinicalPdfDocKind =
  | 'ficha'
  | 'rx'
  | 'termo'
  | 'declaracao'
  | 'recibo'

function sanitizeFilenameSegment(
  raw: string | null | undefined,
  maxLen = 48,
): string {
  const trimmed = (raw ?? '').trim()
  if (!trimmed) return ''
  return trimmed
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w\s-]+/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, maxLen)
}

/** Converte `YYYY-MM-DD` (ou ISO / DD/MM/YYYY) em `YYYY-MM-DD` para o arquivo. */
function resolveFilenameDate(date?: string | null): string {
  const raw = (date ?? '').trim()
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10)
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(raw)) {
    const [dd, mm, yyyy] = raw.split('/')
    return `${yyyy}-${mm}-${dd}`
  }
  return new Date().toISOString().slice(0, 10)
}

/**
 * Base do PDF no atendimento: `{paciente}-{tipo}-{data}`
 * Ex.: `Maria-Silva-rx-2026-03-10`
 */
export function buildClinicalPdfFilenameBase(parts: {
  patientName?: string | null
  docKind: ClinicalPdfDocKind
  date?: string | null
}): string {
  const name = sanitizeFilenameSegment(parts.patientName) || 'paciente'
  const date = resolveFilenameDate(parts.date)
  return `${name}-${parts.docKind}-${date}`
}

export function clinicalDocKindFromDocumentType(
  documentType: ClinicalDocumentType,
  payload?: Record<string, unknown> | DeclarationPayload | null,
): ClinicalPdfDocKind {
  switch (documentType) {
    case 'prescription':
      return 'rx'
    case 'receipt':
      return 'recibo'
    case 'declaration': {
      if (payload && isOpticalResponsibilityDeclaration(payload as DeclarationPayload)) {
        return 'termo'
      }
      return 'declaracao'
    }
    default:
      return 'rx'
  }
}

export function buildPdfFilename(base: string, paperSize: PaperSize): string {
  const safe =
    sanitizeFilenameSegment(base, 100).replace(/-+/g, '-').replace(/^-|-$/g, '') ||
    'documento'

  return `${safe}-${paperSize}.pdf`
}
