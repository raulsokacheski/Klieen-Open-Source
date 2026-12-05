import { formatBrazilPhoneInput } from '@/lib/phone/format-brazil-phone-input'
import { formatCPF } from '@/lib/validation/br-format'
import {
  PERSONAL_INFO_FIELDS,
  type PersonalInfoKey,
} from '@/lib/prontuario/personal-info-fields'

export type PersonalInfoSeed = Partial<Record<PersonalInfoKey, string>>

export function mergePersonalInfoFields(
  saved: Record<string, string>,
  seed: PersonalInfoSeed,
): { merged: Record<string, string>; prefilledKeys: PersonalInfoKey[] } {
  const merged = { ...saved }
  const prefilledKeys: PersonalInfoKey[] = []

  for (const field of PERSONAL_INFO_FIELDS) {
    const current = merged[field.key]?.trim() ?? ''
    const fromSeed = seed[field.key]?.trim() ?? ''
    if (!current && fromSeed) {
      merged[field.key] = fromSeed
      prefilledKeys.push(field.key)
    }
  }

  return { merged, prefilledKeys }
}

export function formatPersonProfileAddress(profile: {
  address_logradouro: string | null
  address_numero: string | null
  address_complemento: string | null
  address_bairro: string | null
  address_cidade: string | null
  address_estado: string | null
  address_cep: string | null
}): string {
  const street = [profile.address_logradouro, profile.address_numero]
    .filter(Boolean)
    .join(', ')
  const cityState = [profile.address_cidade, profile.address_estado].filter(Boolean).join(' - ')
  const parts = [
    street || null,
    profile.address_complemento || null,
    profile.address_bairro || null,
    cityState || null,
    profile.address_cep || null,
  ].filter(Boolean)
  return parts.join(', ')
}

export function formatPhoneForPersonalInfo(phone: string): string {
  return formatBrazilPhoneInput(phone)
}

export function formatCpfForPersonalInfo(cpfDigits: string): string {
  return formatCPF(cpfDigits)
}
