import { normalizePatientNameForKey } from '@/lib/patients/patient-identity'
import { normalizeBrazilPhoneDigits } from '@/lib/phone/normalize-brazil-phone'
import { digitsOnly } from '@/lib/validation/br-tax-id'

export function buildBusinessPatientClientKey(patientId: string): string {
  return `patient:${patientId}`
}

export function parseBusinessPatientClientKey(key: string): string | null {
  const trimmed = key.trim()
  if (!trimmed.startsWith('patient:')) return null
  const id = trimmed.slice('patient:'.length)
  return id || null
}

export function normalizeCpfDigits(raw: string): string | null {
  const digits = digitsOnly(raw)
  return digits.length === 11 ? digits : null
}

export function normalizePhoneDigits(phone: string): string {
  return normalizeBrazilPhoneDigits(phone) || digitsOnly(phone)
}

export function buildAliasKey(phone: string, name: string): string {
  return `${normalizePhoneDigits(phone)}:${normalizePatientNameForKey(name)}`
}

export type PatientAliasSource = 'booking' | 'manual' | 'merged'

export interface PatientIdentityAlias {
  id: string
  phone_digits: string
  normalized_name: string
  display_name: string
  source: PatientAliasSource
}

export interface BusinessPatientSummary {
  id: string
  canonical_name: string
  canonical_phone: string
  cpf_digits: string | null
  aliases: PatientIdentityAlias[]
  booking_count: number
}
