/** Paciente sem telefone de contato — fluxos internos do painel. */
export const PATIENT_CONTACT_PHONE_UNAVAILABLE_LABEL = 'Sem telefone'

export function parseContactPhoneAvailableFlag(raw: FormData | string | null | undefined): boolean {
  const value =
    raw instanceof FormData
      ? String(raw.get('contact_phone_available') ?? '').trim()
      : String(raw ?? '').trim()
  if (value === 'no' || value === 'false' || value === '0') return false
  return true
}

export function isContactPhoneAvailable(value: boolean | null | undefined): boolean {
  return value !== false
}

export function formatPatientContactPhone(
  phone: string | null | undefined,
  contactPhoneAvailable?: boolean | null,
): string {
  if (contactPhoneAvailable === false) return PATIENT_CONTACT_PHONE_UNAVAILABLE_LABEL
  const trimmed = String(phone ?? '').trim()
  if (!trimmed) return PATIENT_CONTACT_PHONE_UNAVAILABLE_LABEL
  return trimmed
}

export function buildNoContactPhoneAliasDigits(businessPatientId: string): string {
  return `nop:${businessPatientId}`
}

export function isNoContactPhoneAliasDigits(phoneDigits: string): boolean {
  return phoneDigits.startsWith('nop:')
}
