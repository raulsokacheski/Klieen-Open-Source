/**
 * Validação de CPF/CNPJ (apenas dígitos verificadores).
 */

export function digitsOnly(v: string): string {
  return v.replace(/\D/g, '')
}

/** CNPJ: 14 dígitos */
export function isValidCNPJDigits(raw: string): boolean {
  const c = digitsOnly(raw)
  if (c.length !== 14) return false
  if (/^(\d)\1+$/.test(c)) return false

  const calc = (digits: string, len: number) => {
    let sum = 0
    let pos = len - 7
    for (let i = len; i >= 1; i--) {
      sum += parseInt(digits.charAt(len - i), 10) * pos--
      if (pos < 2) pos = 9
    }
    const r = sum % 11
    return r < 2 ? 0 : 11 - r
  }

  if (calc(c, 12) !== parseInt(c.charAt(12), 10)) return false
  if (calc(c, 13) !== parseInt(c.charAt(13), 10)) return false
  return true
}

/** CPF: 11 dígitos — algoritmo usual (RFC/Receita) */
export function isValidCPFDigits(raw: string): boolean {
  const cpf = digitsOnly(raw)
  if (cpf.length !== 11) return false
  if (/^(\d)\1{10}$/.test(cpf)) return false

  let sum = 0
  let rest = 0
  for (let i = 1; i <= 9; i++) {
    sum += parseInt(cpf.substring(i - 1, i), 10) * (11 - i)
  }
  rest = (sum * 10) % 11
  if (rest === 10 || rest === 11) rest = 0
  if (rest !== parseInt(cpf.substring(9, 10), 10)) return false

  sum = 0
  for (let i = 1; i <= 10; i++) {
    sum += parseInt(cpf.substring(i - 1, i), 10) * (12 - i)
  }
  rest = (sum * 10) % 11
  if (rest === 10 || rest === 11) rest = 0
  if (rest !== parseInt(cpf.substring(10, 11), 10)) return false

  return true
}

export type LegalPersonType = 'pf' | 'pj'

export function parseLegalPersonType(raw: string | null | undefined): LegalPersonType | null {
  const v = String(raw ?? '').trim().toLowerCase()
  if (v === 'pf' || v === 'pj') return v
  return null
}

/**
 * Cadastro fiscal já concluído (documento válido no tipo esperado).
 * Nesse estado CPF/CNPJ e PF/PJ não devem mais ser alterados.
 */
export function isImmutableBrazilTaxRegistration(
  legal_person_type: unknown,
  cnpjStored: string | null | undefined,
): boolean {
  const storedDigits = digitsOnly(cnpjStored ?? '')
  const explicit =
    legal_person_type === 'pf' || legal_person_type === 'pj' ? legal_person_type : null

  if (explicit === 'pf') {
    return storedDigits.length === 11 && isValidCPFDigits(storedDigits)
  }
  if (explicit === 'pj') {
    return storedDigits.length === 14 && isValidCNPJDigits(storedDigits)
  }

  if (storedDigits.length === 11) return isValidCPFDigits(storedDigits)
  if (storedDigits.length === 14) return isValidCNPJDigits(storedDigits)
  return false
}
