import { formatAsaasMobilePhone } from '@/lib/phone/format-asaas-mobile-phone'
import { isValidBrazilDdd } from '@/lib/phone/brazil-ddd'
import { brazilMobileAlternateDigits } from '@/lib/phone/brazil-mobile-alternate'
import { normalizeBrazilPhoneDigits } from '@/lib/phone/normalize-brazil-phone'

export type AsaasBillingPhoneResult =
  | { ok: true; mobilePhone: string }
  | { error: string }

/**
 * Valida celular BR para cobrança Asaas (DDD + 9 + 8 dígitos, só números).
 * O campo `phone` fixo não é aceito — apenas celular em `mobilePhone`.
 */
export function validateAsaasBillingMobilePhone(raw: string): AsaasBillingPhoneResult {
  const normalized = normalizeBrazilPhoneDigits(String(raw ?? '').trim())
  if (!normalized) {
    return { error: 'Informe um celular válido para cobrança (com DDD).' }
  }

  const local = formatAsaasMobilePhone(normalized)
  if (local.length !== 11) {
    return {
      error: 'Informe um celular com DDD (11 dígitos). Telefone fixo não é aceito na cobrança.',
    }
  }

  const ddd = local.slice(0, 2)
  if (!isValidBrazilDdd(ddd)) {
    return { error: 'DDD inválido. Informe o código de área correto (ex.: 11, 21, 47).' }
  }

  if (local[2] !== '9') {
    return { error: 'Informe um número de celular (deve começar com 9 após o DDD).' }
  }

  return { ok: true, mobilePhone: local }
}

/** Tenta validar o número informado ou a variante com/sem 9º dígito. */
export function resolveAsaasBillingMobilePhone(raw: string): AsaasBillingPhoneResult {
  const direct = validateAsaasBillingMobilePhone(raw)
  if ('mobilePhone' in direct) return direct

  const normalized = normalizeBrazilPhoneDigits(String(raw ?? '').trim())
  const alternate = normalized ? brazilMobileAlternateDigits(normalized) : null
  if (alternate) {
    const altResult = validateAsaasBillingMobilePhone(alternate)
    if ('mobilePhone' in altResult) return altResult
  }

  return direct
}
