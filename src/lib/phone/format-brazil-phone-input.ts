/**
 * Formata telefone BR para input visual `(DD) 99999-9999`.
 * Se o usuário colar com DDI 55, mantém apenas DDD + número local.
 */
export function formatBrazilPhoneInput(value: string): string {
  const rawDigits = String(value ?? '').replace(/\D/g, '')
  if (!rawDigits) return ''

  let localDigits = rawDigits
  if (localDigits.startsWith('55') && localDigits.length > 11) {
    localDigits = localDigits.slice(2)
  }
  localDigits = localDigits.slice(0, 11)

  if (localDigits.length <= 2) return `(${localDigits}`
  if (localDigits.length <= 6) return `(${localDigits.slice(0, 2)}) ${localDigits.slice(2)}`
  if (localDigits.length <= 10) return `(${localDigits.slice(0, 2)}) ${localDigits.slice(2, 6)}-${localDigits.slice(6)}`
  return `(${localDigits.slice(0, 2)}) ${localDigits.slice(2, 7)}-${localDigits.slice(7)}`
}
