/** Entrada monetária BRL só com dígitos (centavos), para inputs controlados no cliente. */

export function digitsOnlyCurrencyInput(raw: string): string {
  return raw.replace(/\D/g, '')
}

export function formatBrlTypingFromDigits(digits: string): string {
  const n = Number(digits || '0')
  return (n / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
}

export function parseDigitsToCents(digits: string): number {
  const n = Number(digits || '0')
  if (!Number.isFinite(n)) return 0
  return n
}
