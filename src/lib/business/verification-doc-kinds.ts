export type VerificationDocKind =
  | 'id_document'
  | 'company_registration'
  | 'authorization_letter'
  | 'other'

export const DOC_KIND_LABELS: Record<VerificationDocKind, string> = {
  id_document: 'Documento com foto (RG, CNH ou equivalente)',
  company_registration: 'Comprovante do CNPJ (Cartão CNPJ ou Contrato Social)',
  authorization_letter: 'Procuração ou autorização de representação',
  other: 'Outro documento de vínculo',
}

export function formatVerificationDocKind(kind: string): string {
  if (kind in DOC_KIND_LABELS) return DOC_KIND_LABELS[kind as VerificationDocKind]
  return kind
}
