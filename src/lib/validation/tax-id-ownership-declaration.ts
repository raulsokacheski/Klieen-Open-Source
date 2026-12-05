export const TAX_ID_OWNERSHIP_DECLARATION_FIELD = 'tax_id_ownership_declaration'

export function isTaxIdOwnershipDeclarationAccepted(formData: FormData): boolean {
  const raw = String(formData.get(TAX_ID_OWNERSHIP_DECLARATION_FIELD) ?? '').trim().toLowerCase()
  return raw === 'yes' || raw === 'on' || raw === 'true' || raw === '1'
}

export function taxIdOwnershipDeclarationError(formData: FormData): string | null {
  if (isTaxIdOwnershipDeclarationAccepted(formData)) return null
  return 'Confirme que você é responsável pelo estabelecimento e pelo documento informado.'
}
