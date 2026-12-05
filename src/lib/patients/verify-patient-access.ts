import 'server-only'

import { createClient } from '@/lib/db-client/server'
import { normalizeBrazilPhoneDigits } from '@/lib/phone/normalize-brazil-phone'
import { patientNamesMatch } from '@/lib/patients/patient-identity'

/**
 * Confere se o profissional vinculado enxerga o paciente (booking ou manual).
 * Server-only — não exportar de arquivos `'use server'` (evita businessId/professionalId do cliente).
 */
export async function verifyPatientAccess(
  businessId: string,
  linkedProfId: string,
  patientPhone: string,
  patientName: string,
): Promise<boolean> {
  const supabase = await createClient()
  const phone = normalizeBrazilPhoneDigits(patientPhone)
  const name = patientName.trim()
  if (!name) return false

  const { data: bookings } = await supabase
    .from('booking_requests')
    .select('id, patient_name')
    .eq('business_id', businessId)
    .eq('professional_id', linkedProfId)
    .eq('patient_phone', phone)

  if ((bookings ?? []).some((row) => patientNamesMatch(String(row.patient_name ?? ''), name))) {
    return true
  }

  const { data: manualRows } = await supabase
    .from('manual_patients')
    .select('id, patient_name, professional_id')
    .eq('business_id', businessId)
    .eq('patient_phone', phone)
    .eq('professional_id', linkedProfId)

  return (manualRows ?? []).some((row) => patientNamesMatch(String(row.patient_name ?? ''), name))
}
