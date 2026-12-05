import { normalizeBrazilPhoneDigits } from '@/lib/phone/normalize-brazil-phone'
import { normalizePatientNameForKey } from '@/lib/patients/normalize-patient-name'

export { buildBusinessPatientClientKey, parseBusinessPatientClientKey } from './business-patient'
export { normalizePatientDisplayName, normalizePatientNameForKey } from '@/lib/patients/normalize-patient-name'

export function patientNamesMatch(a: string, b: string): boolean {
  return normalizePatientNameForKey(a) === normalizePatientNameForKey(b)
}

export function phoneDigitsOnly(phone: string): string {
  return phone.replace(/\D/g, '')
}

/** Composite client key: `{phoneDigits}:{normalizedName}` */
export function buildPatientClientKey(phone: string, name: string): string {
  const normalizedPhone = normalizeBrazilPhoneDigits(phone)
  const phoneKey = normalizedPhone || phoneDigitsOnly(phone) || name.trim()
  const nameKey = normalizePatientNameForKey(name)
  return `${phoneKey}:${nameKey}`
}

export type ParsedPatientClientKey =
  | { kind: 'manual'; manualId: string }
  | { kind: 'patient'; patientId: string }
  | { kind: 'identity'; phoneDigits: string; normalizedName: string }
  | { kind: 'legacy-phone'; phoneDigits: string }

export function parsePatientClientKey(key: string): ParsedPatientClientKey | null {
  const trimmed = key.trim()
  if (!trimmed) return null

  if (trimmed.startsWith('patient:')) {
    const patientId = trimmed.slice('patient:'.length)
    return patientId ? { kind: 'patient', patientId } : null
  }

  if (trimmed.startsWith('manual:')) {    const manualId = trimmed.slice('manual:'.length)
    return manualId ? { kind: 'manual', manualId } : null
  }

  const colonIdx = trimmed.indexOf(':')
  if (colonIdx === -1) {
    const phoneDigits = phoneDigitsOnly(trimmed)
    return phoneDigits ? { kind: 'legacy-phone', phoneDigits } : null
  }

  const phoneDigits = trimmed.slice(0, colonIdx)
  const normalizedName = trimmed.slice(colonIdx + 1).trim()
  if (!phoneDigits || !normalizedName) return null

  return { kind: 'identity', phoneDigits, normalizedName }
}

/** Unique patient count key for reports (phone + normalized name). */
export function buildPatientUniqueKey(phone: string, name: string): string {
  return buildPatientClientKey(phone, name)
}
