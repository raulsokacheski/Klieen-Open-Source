/**
 * Normaliza dígitos de telefone BR para persistência / Evolution WhatsApp:
 * remove não-dígitos, corta trunk "0", e garante código de país **55**
 * quando há 10 ou 11 dígitos sem DDI (mesmo padrão do fluxo nativo atual).
 *
 * Retorna string vazia se ficar inválido (fora do intervalo esperado pela Evolution).
 */
export function normalizeBrazilPhoneDigits(input: string): string {
  const raw = String(input ?? '').trim()
  if (!raw) return ''

  let numerics: string
  if (raw.includes('@')) {
    numerics = (raw.split('@')[0] ?? '').replace(/\D/g, '')
  } else {
    numerics = raw.replace(/\D/g, '')
  }

  let d = numerics
  if (!d) return ''

  if (d.startsWith('0')) d = d.slice(1)

  // DDI 55 repetido (ex.: wa.me/55 + número já com 55) → BR com DDI tem no máx. 13 dígitos
  while (d.startsWith('55') && d.length > 13) {
    d = d.slice(2)
  }

  if ((d.length === 10 || d.length === 11) && !d.startsWith('55')) {
    d = `55${d}`
  }

  const digitCount = d.length
  if (digitCount < 10 || digitCount > 15) return ''

  return d
}

/**
 * Link `wa.me` com DDI já normalizado (não prefixa `55` de novo).
 * Aceita número com ou sem DDI / máscara — usa `normalizeBrazilPhoneDigits`.
 */
export function buildWhatsAppMeUrl(input: string | null | undefined, text?: string): string | null {
  const digits = normalizeBrazilPhoneDigits(String(input ?? ''))
  if (!digits) return null
  const base = `https://wa.me/${digits}`
  if (text == null || text === '') return base
  return `${base}?text=${encodeURIComponent(text)}`
}
