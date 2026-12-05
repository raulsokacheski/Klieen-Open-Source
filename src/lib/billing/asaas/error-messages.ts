/** Códigos de erro Asaas mapeados para etapa do checkout transparente. */
export type CheckoutErrorStep = 1 | 2 | 3

export type MappedAsaasBillingError = {
  message: string
  checkoutStep?: CheckoutErrorStep
}

type AsaasApiError = { code?: string; description?: string }

const CHECKOUT_STEP_BY_CODE: Record<string, CheckoutErrorStep> = {
  invalid_mobilePhone: 1,
  invalid_phone: 1,
  invalid_cpfCnpj: 1,
  invalid_name: 1,
  invalid_email: 1,
  invalid_postalCode: 2,
  invalid_address: 2,
  invalid_addressNumber: 2,
  invalid_province: 2,
  invalid_state: 2,
  invalid_city: 2,
  invalid_creditCard: 3,
  invalid_creditCardHolderInfo: 3,
  invalid_holderName: 3,
  invalid_expiryMonth: 3,
  invalid_expiryYear: 3,
  invalid_ccv: 3,
}

/** Códigos cujo fallback genérico não deve ocultar a `description` do Asaas. */
const GENERIC_CODE_FALLBACKS = new Set(['invalid_creditCard', 'invalid_creditCardHolderInfo'])

const USER_MESSAGE_BY_CODE: Record<string, string> = {
  invalid_mobilePhone:
    'O celular informado não foi aceito na cobrança. Confira o DDD e use um número de celular válido (11 dígitos, com 9 após o DDD). Ex.: (11) 91234-5678.',
  invalid_phone:
    'O telefone informado não foi aceito na cobrança. Use um celular válido com DDD.',
  invalid_cpfCnpj: 'CPF ou CNPJ inválido. Revise o documento informado.',
  invalid_postalCode: 'CEP inválido. Revise o endereço de cobrança.',
  invalid_address: 'Endereço inválido. Revise o logradouro e o número.',
  invalid_addressNumber: 'Número do endereço inválido ou ausente.',
  invalid_province: 'Bairro inválido. Revise o endereço de cobrança.',
  invalid_state: 'Estado (UF) inválido. Revise o endereço de cobrança.',
  invalid_creditCard: 'Dados do cartão recusados. Verifique número, validade e CVV.',
  invalid_creditCardHolderInfo:
    'Dados do titular do cartão recusados. Revise nome, CPF, telefone e endereço de cobrança.',
  invalid_holderName:
    'Nome do titular do cartão inválido. Informe o nome completo como está impresso no cartão.',
  invalid_expiryMonth: 'Mês de validade inválido. Use um valor entre 01 e 12.',
  invalid_expiryYear: 'Ano de validade inválido ou cartão vencido.',
  invalid_ccv: 'CVV inválido. Verifique os 3 ou 4 dígitos no verso do cartão.',
}

/** Mensagens refinadas para descrições exatas retornadas pelo Asaas. */
const DESCRIPTION_USER_MESSAGE: Record<string, string> = {
  'nome do portador inválido':
    'Nome do titular do cartão inválido. Informe o nome completo como está impresso no cartão.',
  'nome do portador é obrigatório':
    'Informe o nome do titular do cartão como está impresso no cartão.',
  'número do cartão de crédito inválido': 'Número do cartão inválido. Verifique os dígitos informados.',
  'número do cartão inválido': 'Número do cartão inválido. Verifique os dígitos informados.',
  'código de segurança inválido': 'CVV inválido. Verifique os 3 ou 4 dígitos no verso do cartão.',
  'mês de expiração inválido': 'Mês de validade inválido. Use um valor entre 01 e 12.',
  'ano de expiração inválido': 'Ano de validade inválido ou cartão vencido.',
}

const DESCRIPTION_STEP_PATTERNS: Array<{ pattern: RegExp; step: CheckoutErrorStep }> = [
  { pattern: /portador|titular|holder|cart[aã]o|cvv|ccv|validade|expir/i, step: 3 },
  { pattern: /cep|endere[cç]o|bairro|logradouro|cidade|estado|\buf\b/i, step: 2 },
  { pattern: /cpf|cnpj|telefone|celular|e-?mail|nome/i, step: 1 },
]

function tryParseJsonArray(raw: string): AsaasApiError[] | null {
  const trimmed = raw.trim()
  if (!trimmed.startsWith('[')) return null
  try {
    const parsed = JSON.parse(trimmed) as unknown
    return Array.isArray(parsed) ? (parsed as AsaasApiError[]) : null
  } catch {
    return null
  }
}

function tryParseJsonObject(raw: string): AsaasApiError[] | null {
  const trimmed = raw.trim()
  if (!trimmed.startsWith('{')) return null
  try {
    const parsed = JSON.parse(trimmed) as unknown
    if (!parsed || typeof parsed !== 'object') return null
    if (Array.isArray((parsed as { errors?: unknown }).errors)) {
      return (parsed as { errors: AsaasApiError[] }).errors
    }
    const single = parsed as AsaasApiError
    if (single.code || single.description) return [single]
  } catch {
    return null
  }
  return null
}

/** Extrai o payload JSON de erros Asaas de mensagens internas ou respostas da API. */
export function extractAsaasApiErrors(raw: string): AsaasApiError[] {
  const direct = tryParseJsonArray(raw)
  if (direct?.length) return direct

  const objectErrors = tryParseJsonObject(raw)
  if (objectErrors?.length) return objectErrors

  const wrapped = raw.match(/Asaas\s+\d+:\s*(\[[\s\S]*\]|\{[\s\S]*\})\s*$/)
  if (wrapped?.[1]) {
    const innerArray = tryParseJsonArray(wrapped[1])
    if (innerArray?.length) return innerArray
    const innerObject = tryParseJsonObject(wrapped[1])
    if (innerObject?.length) return innerObject
  }

  return []
}

function polishAsaasDescription(description: string): string {
  const trimmed = description.trim()
  if (!trimmed) return ''
  const withTitular = trimmed.replace(/\bportador\b/gi, 'titular do cartão')
  return withTitular.endsWith('.') ? withTitular : `${withTitular}.`
}

function resolveErrorText(code: string, description: string): string {
  const desc = description.trim()
  const descKey = desc.toLowerCase()
  const codeMessage = code ? USER_MESSAGE_BY_CODE[code] : undefined

  if (descKey && DESCRIPTION_USER_MESSAGE[descKey]) {
    return DESCRIPTION_USER_MESSAGE[descKey]
  }

  const codeIsSpecific = Boolean(codeMessage && !GENERIC_CODE_FALLBACKS.has(code))
  if (desc && !codeIsSpecific) {
    return polishAsaasDescription(desc)
  }

  return codeMessage || polishAsaasDescription(desc) || ''
}

function inferCheckoutStep(code: string, description: string): CheckoutErrorStep | undefined {
  if (code && CHECKOUT_STEP_BY_CODE[code]) return CHECKOUT_STEP_BY_CODE[code]
  for (const { pattern, step } of DESCRIPTION_STEP_PATTERNS) {
    if (pattern.test(description)) return step
  }
  return undefined
}

function humanizeAsaasErrors(errors: AsaasApiError[], fallback: string): MappedAsaasBillingError {
  if (errors.length === 0) {
    return { message: fallback }
  }

  let checkoutStep: CheckoutErrorStep | undefined
  const parts: string[] = []

  for (const item of errors) {
    const code = String(item.code ?? '').trim()
    const description = String(item.description ?? '').trim()
    const step = inferCheckoutStep(code, description)
    if (step && !checkoutStep) checkoutStep = step

    const text = resolveErrorText(code, description)
    if (text && !parts.includes(text)) parts.push(text)
  }

  return {
    message: parts.length > 0 ? parts.join(' ') : fallback,
    checkoutStep,
  }
}

export function mapAsaasBillingError(raw: string, fallback: string): MappedAsaasBillingError {
  const trimmed = raw.trim()
  const parsed = extractAsaasApiErrors(trimmed)
  if (parsed.length > 0) {
    return humanizeAsaasErrors(parsed, fallback)
  }

  // Mensagem já traduzida ou validação local — não substituir pelo fallback genérico.
  if (trimmed && trimmed !== fallback) {
    return { message: trimmed }
  }

  return { message: fallback }
}

export type AsaasUserFacingError = {
  error: string
  errorStep?: CheckoutErrorStep
}

export function toAsaasUserFacingError(
  status: number,
  raw: string,
  fallback: string,
): AsaasUserFacingError {
  void status
  const mapped = mapAsaasBillingError(raw, fallback)
  return mapped.checkoutStep
    ? { error: mapped.message, errorStep: mapped.checkoutStep }
    : { error: mapped.message }
}

export function formatAsaasBillingErrorForUser(
  status: number,
  raw: string,
  fallback: string,
): MappedAsaasBillingError {
  void status
  return mapAsaasBillingError(raw, fallback)
}
