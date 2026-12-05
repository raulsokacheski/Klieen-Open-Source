/**
 * Alternância do 9º dígito em celulares BR (55 + DDD + local).
 * WhatsApp/Evolution podem reconhecer só uma das variantes (exists: true/false).
 */

import { normalizeBrazilPhoneDigits } from '@/lib/phone/normalize-brazil-phone'

/** Retorna dígitos normalizados ou string vazia. */
export function digitsOnlyPhone(input: string): string {
  return String(input ?? '').replace(/\D/g, '')
}

/**
 * Gera a outra variante BR (com ↔ sem 9 após o DDD) quando aplicável.
 * Ex.: 5511999887766 ↔ 55119887766
 */
export function brazilMobileAlternateDigits(digits: string): string | null {
  const d = normalizeBrazilPhoneDigits(digits) || digitsOnlyPhone(digits)
  if (!d.startsWith('55')) return null

  const afterCountry = d.slice(2)
  if (afterCountry.length !== 10 && afterCountry.length !== 11) return null

  const ddd = afterCountry.slice(0, 2)
  const local = afterCountry.slice(2)
  if (!/^\d{2}$/.test(ddd) || !/^\d{8,9}$/.test(local)) return null

  if (local.length === 9 && local.startsWith('9')) {
    return `55${ddd}${local.slice(1)}`
  }

  if (local.length === 8) {
    return `55${ddd}9${local}`
  }

  return null
}

export function formatBrazilPhoneForDisplay(digits: string): string {
  const raw = String(digits ?? '').trim()
  if (!raw) return '—'
  if (raw === 'Dados ocultados pelo paciente') return raw

  const d = normalizeBrazilPhoneDigits(raw) || digitsOnlyPhone(raw)
  if (!d) return raw

  if (d.length === 13 && d.startsWith('55')) {
    return `+${d.slice(0, 2)} (${d.slice(2, 4)}) ${d.slice(4, 9)}-${d.slice(9)}`
  }
  if (d.length === 12 && d.startsWith('55')) {
    return `+${d.slice(0, 2)} (${d.slice(2, 4)}) ${d.slice(4, 8)}-${d.slice(8)}`
  }
  if (d.length === 11) {
    return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
  }
  if (d.length === 10) {
    return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  }
  return raw
}
