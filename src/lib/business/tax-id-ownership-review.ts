import type { LegalPersonType } from '@/lib/validation/br-tax-id'

export const TAX_ID_OWNERSHIP_REVIEW_CATEGORY = 'tax_id_ownership_review' as const

export const TAX_ID_OWNERSHIP_REVIEW_SUBJECT =
  'Revisão de titularidade — CPF/CNPJ já cadastrado'

export type TicketCategory = 'general' | typeof TAX_ID_OWNERSHIP_REVIEW_CATEGORY

export function maskBrazilTaxId(digits: string, personType: LegalPersonType): string {
  if (personType === 'pf') {
    if (digits.length !== 11) return '***.***.***-**'
    return `***.${digits.slice(3, 6)}.${digits.slice(6, 9)}-**`
  }
  if (digits.length !== 14) return '**.***.***/****-**'
  return `**.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-**`
}

export function buildTaxIdOwnershipReviewMessage(opts: {
  personType: LegalPersonType
  taxDigits: string
  proposedBusinessName: string
  userNotes: string | null
  context: 'register' | 'legal_update'
}): string {
  const docLabel = opts.personType === 'pf' ? 'CPF' : 'CNPJ'
  const masked = maskBrazilTaxId(opts.taxDigits, opts.personType)
  const contextLabel =
    opts.context === 'register'
      ? 'Cadastro de novo negócio'
      : 'Alteração de dados cadastrais'

  const lines = [
    'Solicitação de revisão de titularidade do documento fiscal.',
    '',
    `Contexto: ${contextLabel}`,
    `Documento (${docLabel}): ${masked}`,
    `Nome pretendido do negócio: ${opts.proposedBusinessName.trim() || '—'}`,
    '',
    'O solicitante afirma ser titular ou representante legal deste documento e solicita análise administrativa.',
  ]

  if (opts.userNotes?.trim()) {
    lines.push('', 'Observações do solicitante:', opts.userNotes.trim())
  }

  lines.push(
    '',
    'Próximos passos sugeridos para o admin:',
    '1. Conferir documentos/comprovantes enviados pelo solicitante (se houver).',
    '2. Verificar titularidade no painel Admin → Negócios.',
    '3. Resolver o chamado e orientar o usuário por e-mail ou resposta no ticket.',
  )

  return lines.join('\n')
}
