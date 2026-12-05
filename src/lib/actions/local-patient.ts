'use server'

import { ownedActiveBusinessId } from '@/lib/actions/local-business'
import { query } from '@/lib/db/client'

export type LocalPatientVisit = {
  booking_id: string
  preferred_date: string
  preferred_time: string
  service_name: string | null
  note_content: string | null
}

export type LocalPatient = {
  id: string
  canonical_name: string
  canonical_phone: string
  visits: LocalPatientVisit[]
}

type PatientRow = {
  id: string
  canonical_name: string
  canonical_phone: string
  booking_id: string | null
  preferred_date: string | null
  preferred_time: string | null
  service_name: string | null
  note_content: string | null
}

export async function listActiveBusinessPatients(): Promise<LocalPatient[]> {
  const businessId = await ownedActiveBusinessId()
  if (!businessId) return []
  const rows = await query<PatientRow>(
    `SELECT bp.id,
            bp.canonical_name,
            bp.canonical_phone,
            br.id AS booking_id,
            br.preferred_date::text AS preferred_date,
            to_char(br.preferred_time, 'HH24:MI') AS preferred_time,
            br.service_name,
            n.content AS note_content
       FROM public.business_patients bp
       LEFT JOIN public.booking_requests br
         ON br.business_patient_id = bp.id
        AND br.business_id = bp.business_id
        AND br.status <> 'cancelled'
       LEFT JOIN public.booking_attendance_notes n
         ON n.booking_id = br.id
        AND n.business_id = br.business_id
      WHERE bp.business_id = $1
      ORDER BY bp.canonical_name, br.preferred_date DESC NULLS LAST, br.preferred_time DESC NULLS LAST`,
    [businessId],
  )

  const patients: LocalPatient[] = []
  for (const row of rows) {
    let patient = patients.find((item) => item.id === row.id)
    if (!patient) {
      patient = {
        id: row.id,
        canonical_name: row.canonical_name,
        canonical_phone: row.canonical_phone,
        visits: [],
      }
      patients.push(patient)
    }
    if (!row.booking_id || !row.preferred_date || !row.preferred_time) continue
    patient.visits.push({
      booking_id: row.booking_id,
      preferred_date: row.preferred_date,
      preferred_time: row.preferred_time,
      service_name: row.service_name,
      note_content: row.note_content,
    })
  }
  return patients
}
