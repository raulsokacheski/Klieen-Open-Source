/** Nome que aparece na fatura Asaas. Vazio até quem hospeda preencher LEGAL_NAME. */
export function klieenBillingLegalName(): string {
  return process.env.LEGAL_NAME?.trim() ?? ''
}

/** Aviso exibido no checkout. O nome real entra na cobrança no servidor, via LEGAL_NAME. */
export const KLIEEN_BILLING_INVOICE_NOTICE =
  'Klieen by ConectaKS. Se esta instância cobrar pelo Asaas, o nome na fatura é o valor de LEGAL_NAME.'

/** Sufixo nas descrições de cobrança enviadas ao Asaas. Sem LEGAL_NAME, a descrição segue sem sufixo. */
export function withKlieenBillingMerchant(description: string): string {
  const legal = klieenBillingLegalName()
  const trimmed = description.trim()
  if (!legal) return trimmed
  if (!trimmed) return legal
  if (trimmed.includes(legal)) return trimmed
  return `${trimmed} · ${legal}`
}
