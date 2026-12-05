/**
 * Normaliza telefone BR local para persistência de cadastro (sem DDI):
 * mantém apenas DDD + número (10 ou 11 dígitos).
 */
export function normalizeBrazilLocalPhoneDigits(input: string): string {
  const raw = String(input ?? '').trim()
  if (!raw) return ''

  let digits = raw.replace(/\D/g, '')
  if (!digits) return ''

  if (digits.startsWith('55') && digits.length > 11) {
    digits = digits.slice(2)
  }
  if (digits.startsWith('0') && digits.length > 11) {
    digits = digits.slice(1)
  }

  if (digits.length !== 10 && digits.length !== 11) return ''
  return digits
}
