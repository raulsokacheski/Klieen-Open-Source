import { normalizePatientNameForKey } from '@/lib/patients/normalize-patient-name'
import { normalizeBrazilPhoneDigits } from '@/lib/phone/normalize-brazil-phone'

export type ReusableScheduledCandidate = {
  id: string
  patient_name: string | null
  patient_phone: string | null
  business_patient_id: string | null
  preferred_time: string | null
  checked_in_at?: string | null
}

function hmToMins(hm: string): number {
  const [h, m] = hm.slice(0, 5).split(':').map(Number)
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0
  return h * 60 + m
}

/** Mesmo paciente do walk-in: cadastro, telefone ou nome normalizado. */
export function matchesWalkInPatient(
  row: ReusableScheduledCandidate,
  input: { name: string; phone: string; businessPatientId?: string | null },
): boolean {
  if (input.businessPatientId && row.business_patient_id === input.businessPatientId) {
    return true
  }
  const phone = normalizeBrazilPhoneDigits(input.phone)
  const rowPhone = normalizeBrazilPhoneDigits(row.patient_phone ?? '')
  if (phone.length >= 12 && rowPhone.length >= 12 && phone === rowPhone) return true
  const nameKey = normalizePatientNameForKey(input.name)
  const rowName = normalizePatientNameForKey(row.patient_name ?? '')
  return Boolean(nameKey) && nameKey === rowName
}

/** Entre horários de hoje, escolhe o mais próximo de agora (BRT HH:MM). */
export function pickClosestScheduledBookingId(
  rows: Array<{ id: string; preferred_time: string | null }>,
  nowHm: string,
): string | null {
  if (rows.length === 0) return null
  const nowMins = hmToMins(nowHm)
  let bestId = rows[0]!.id
  let bestDist = Number.POSITIVE_INFINITY
  for (const row of rows) {
    const dist = Math.abs(hmToMins(row.preferred_time ?? '00:00') - nowMins)
    if (dist < bestDist) {
      bestDist = dist
      bestId = row.id
    }
  }
  return bestId
}
