import 'server-only'

import { query } from '@/lib/db/client'
import { normalizePatientDisplayName, normalizePatientNameForKey } from '@/lib/patients/normalize-patient-name'

/*
 * Paciente do consultório no fluxo local (/painel e /c/[slug]). Recebe `businessId` do chamador:
 * só para actions que derivaram o negócio da sessão ou do slug público. Nunca 'use server'.
 */

function uniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === '23505'
}

function findPatientId(businessId: string, phoneDigits: string, nameKey: string): Promise<string | null> {
  return query<{ business_patient_id: string }>(
    `SELECT business_patient_id
       FROM public.patient_identity_aliases
      WHERE business_id = $1
        AND phone_digits = $2
        AND normalized_name = $3`,
    [businessId, phoneDigits, nameKey],
  ).then((rows) => rows[0]?.business_patient_id ?? null)
}

export async function ensureLocalBusinessPatient(
  businessId: string,
  phoneDigits: string,
  rawName: string,
): Promise<string> {
  const displayName = normalizePatientDisplayName(rawName)
  const nameKey = normalizePatientNameForKey(displayName)
  const found = await findPatientId(businessId, phoneDigits, nameKey)
  if (found) return found

  const created = await query<{ id: string }>(
    `INSERT INTO public.business_patients (business_id, canonical_name, canonical_phone)
     VALUES ($1, $2, $3)
     RETURNING id`,
    [businessId, displayName, phoneDigits],
  )
  const patientId = created[0]?.id
  if (!patientId) throw new Error('Paciente não criado')

  try {
    await query(
      `INSERT INTO public.patient_identity_aliases (
         business_id, business_patient_id, phone_digits, normalized_name, display_name
       ) VALUES ($1, $2, $3, $4, $5)`,
      [businessId, patientId, phoneDigits, nameKey, displayName],
    )
    return patientId
  } catch (error) {
    if (!uniqueViolation(error)) throw error
    await query(
      `DELETE FROM public.business_patients bp
        WHERE bp.id = $1
          AND NOT EXISTS (
            SELECT 1 FROM public.patient_identity_aliases a WHERE a.business_patient_id = bp.id
          )`,
      [patientId],
    )
    const winner = await findPatientId(businessId, phoneDigits, nameKey)
    if (!winner) throw error
    return winner
  }
}
