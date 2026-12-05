export type CardExpiryResult =
  | { ok: true; month: string; year: string }
  | { error: string }

/** Valida MM/AA ou MM/AAAA — mês 01–12 e não vencido. */
export function validateCardExpiry(raw: string, now = new Date()): CardExpiryResult {
  const digits = String(raw ?? '').replace(/\D/g, '')
  if (digits.length < 4) {
    return { error: 'Informe a validade no formato MM/AA.' }
  }

  const month = digits.slice(0, 2)
  const yearSuffix = digits.slice(2, 4)
  const monthNum = Number(month)
  if (monthNum < 1 || monthNum > 12) {
    return { error: 'Mês inválido — use um valor entre 01 e 12.' }
  }

  const year = 2000 + Number(yearSuffix)
  const expiryEnd = new Date(year, monthNum, 0, 23, 59, 59, 999)
  const startOfCurrentMonth = new Date(now.getFullYear(), now.getMonth(), 1)
  if (expiryEnd < startOfCurrentMonth) {
    return { error: 'Cartão vencido — verifique mês e ano de validade.' }
  }

  return { ok: true, month, year: String(year) }
}

/** Máscara MM/AA com mês limitado a 01–12 enquanto digita. */
export function maskCardExpiryInput(raw: string): string {
  let digits = raw.replace(/\D/g, '').slice(0, 4)
  if (!digits) return ''

  if (digits.length === 1) {
    const first = Number(digits[0])
    if (first > 1) digits = `0${digits}`
  }

  if (digits.length >= 2) {
    let month = Number(digits.slice(0, 2))
    if (month === 0) month = 1
    if (month > 12) month = 12
    digits = String(month).padStart(2, '0') + digits.slice(2)
  }

  if (digits.length <= 2) return digits
  return `${digits.slice(0, 2)}/${digits.slice(2)}`
}
