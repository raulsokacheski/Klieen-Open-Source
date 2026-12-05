function readEnv(name: string): string {
  return process.env[name]?.trim() ?? ''
}

function formatCnpj(value: string): string {
  const digits = value.replace(/\D/g, '')
  if (digits.length !== 14) return value.trim()
  return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12)}`
}

const legalName = readEnv('LEGAL_NAME')
const cnpjRaw = readEnv('LEGAL_CNPJ')
const addressLine = readEnv('LEGAL_ADDRESS')
const supportEmail = readEnv('LEGAL_SUPPORT_EMAIL')

/** Identidade pública do software. Dados do operador vêm do ambiente de quem hospeda. */
export const KLIEEN_COMPANY = {
  productName: 'KLIEEN',
  creditName: 'ConectaKS',
  productCredit: 'Klieen by ConectaKS',
  legalName,
  cnpj: cnpjRaw.replace(/\D/g, ''),
  cnpjFormatted: cnpjRaw ? formatCnpj(cnpjRaw) : '',
  addressLine,
  supportEmail,
  dpoLabel: readEnv('LEGAL_DPO_LABEL') || 'Encarregado de dados desta instância',
} as const

const CONFIGURE_HINT =
  'Quem hospeda esta instância é o controlador dos dados. Preencha LEGAL_NAME, LEGAL_CNPJ, LEGAL_ADDRESS e LEGAL_SUPPORT_EMAIL no ambiente.'

export function hasLegalIdentity(): boolean {
  return Boolean(KLIEEN_COMPANY.legalName && KLIEEN_COMPANY.supportEmail)
}

export function klieenCompanyAddressLine(): string {
  return KLIEEN_COMPANY.addressLine
}

/** Crédito do software. Não publica CNPJ nem endereço de quem desenvolveu. */
export function klieenDeveloperNotice(): string {
  return 'Klieen by ConectaKS. Software livre sob a licença MIT.'
}

/** Linha compacta: operador configurado, ou só o crédito do software. */
export function klieenLegalEntityLine(): string {
  if (!KLIEEN_COMPANY.legalName) return 'Klieen by ConectaKS · licença MIT'
  if (!KLIEEN_COMPANY.cnpjFormatted) return KLIEEN_COMPANY.legalName
  return `${KLIEEN_COMPANY.legalName} · CNPJ ${KLIEEN_COMPANY.cnpjFormatted}`
}

/** Parágrafo de abertura dos documentos legais. */
export function klieenLegalEntityParagraph(): string {
  if (!KLIEEN_COMPANY.legalName) {
    return `O KLIEEN é um software livre (Klieen by ConectaKS), distribuído sob a licença MIT. ${CONFIGURE_HINT}`
  }

  const bits = [`Esta instância do KLIEEN é operada por ${KLIEEN_COMPANY.legalName}`]
  if (KLIEEN_COMPANY.cnpjFormatted) bits.push(`CNPJ ${KLIEEN_COMPANY.cnpjFormatted}`)
  if (KLIEEN_COMPANY.addressLine) bits.push(KLIEEN_COMPANY.addressLine)
  return `${bits.join(', ')}. O software foi desenvolvido pela ConectaKS e é distribuído sob a licença MIT.`
}

/** Controlador e encarregado (LGPD). A ConectaKS não opera a instância de terceiros. */
export function klieenControllerContactParagraph(): string {
  if (!hasLegalIdentity()) {
    return `O controlador dos dados pessoais é quem hospeda esta instância, não a ConectaKS. ${CONFIGURE_HINT}`
  }

  const seat = KLIEEN_COMPANY.addressLine ? `, ${KLIEEN_COMPANY.addressLine}` : ''
  const cnpj = KLIEEN_COMPANY.cnpjFormatted ? `, CNPJ ${KLIEEN_COMPANY.cnpjFormatted}` : ''
  return `Controladora desta instância: ${KLIEEN_COMPANY.legalName}${cnpj}${seat}. Encarregado: ${KLIEEN_COMPANY.dpoLabel}, contato ${KLIEEN_COMPANY.supportEmail}.`
}

/** Frase de contato para políticas. Não inventa e-mail quando o ambiente está vazio. */
export function klieenSupportContactPhrase(): string {
  if (KLIEEN_COMPANY.supportEmail) return `o e-mail ${KLIEEN_COMPANY.supportEmail}`
  return 'o canal informado por quem hospeda esta instância (variável LEGAL_SUPPORT_EMAIL)'
}
