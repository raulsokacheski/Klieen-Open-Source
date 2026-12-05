/** Normaliza código beta: uppercase, trim, remove espaços internos. */
export function normalizeBetaAccessCode(raw: string): string {
  return raw.trim().toUpperCase().replace(/\s+/g, '')
}
