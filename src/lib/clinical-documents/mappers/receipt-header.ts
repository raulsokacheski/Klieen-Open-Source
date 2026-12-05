import type { ClinicalEditorContext } from '@/lib/actions/clinical-editor-context'
import type { DocumentHeader } from '../types/prescription'
import { resolveDocumentHeader } from './document-header-resolver'

export function resolveReceiptHeader(context: ClinicalEditorContext): DocumentHeader {
  return resolveDocumentHeader(
    context.receiptIssuerMode,
    context.professionalHeader,
    context.clinicHeader,
  )
}
