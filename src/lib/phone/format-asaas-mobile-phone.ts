import { normalizeBrazilPhoneDigits } from '@/lib/phone/normalize-brazil-phone'

/** Converte telefone BR normalizado (55DDDN…) para o formato local esperado pelo Asaas. */
export function formatAsaasMobilePhone(raw: string): string {
  const normalized = normalizeBrazilPhoneDigits(String(raw ?? '').trim()) || String(raw ?? '').replace(/\D/g, '')
  if (!normalized) return ''
  if (normalized.startsWith('55') && normalized.length >= 12) {
    return normalized.slice(2)
  }
  return normalized
}
