import 'server-only'

import { createClient } from '@/lib/db-client/server'
import { createAdminClient } from '@/lib/db-client/admin'
import { normalizePatientDisplayName } from '@/lib/patients/normalize-patient-name'
import { normalizePatientNameForKey } from '@/lib/patients/patient-identity'
import { normalizePhoneDigits } from '@/lib/patients/business-patient'
import { ensureBusinessPatient } from '@/lib/patients/business-patient-identity'

/*
 * Recebe `businessId` do chamador: só para código de servidor que já validou o agendamento
 * contra a sessão. A action pública é `ensureBookingBusinessPatientLinked` (booking-request.ts).
 */

const PATIENT_DATA_HIDDEN_PHONE = 'Dados ocultados pelo paciente'

export type LinkedBusinessPatientResult = {
  id: string
  created: boolean
}

/** Garante `business_patient_id` no agendamento a partir de telefone + nome. Idempotente. */
export async function ensureBookingBusinessPatientLinkedForBusiness(
  bookingId: string,
  businessId: string,
  patientPhone: string,
  patientName: string,
  contactPhoneAvailable = true,
): Promise<string | null> {
  const linked = await ensureBookingBusinessPatientLinkedDetailed(
    bookingId,
    businessId,
    patientPhone,
    patientName,
    contactPhoneAvailable,
  )
  return linked?.id ?? null
}

/** Igual ao vínculo acima, com flag `created` para histórico do paciente. */
export async function ensureBookingBusinessPatientLinkedDetailed(
  bookingId: string,
  businessId: string,
  patientPhone: string,
  patientName: string,
  contactPhoneAvailable = true,
): Promise<LinkedBusinessPatientResult | null> {
  if (!bookingId || !businessId) return null

  const supabase = await createClient()
  const { data: row } = await supabase
    .from('booking_requests')
    .select('business_patient_id')
    .eq('id', bookingId)
    .eq('business_id', businessId)
    .maybeSingle()

  if (row?.business_patient_id) {
    return { id: row.business_patient_id as string, created: false }
  }

  const name = normalizePatientDisplayName(patientName)
  const phone = patientPhone.trim()
  if (!name) return null
  if (contactPhoneAvailable && (!phone || phone === PATIENT_DATA_HIDDEN_PHONE)) return null

  const ensured = await ensureBusinessPatient(businessId, patientPhone, name, 'booking', {
    contactPhoneAvailable,
  })
  if ('error' in ensured) return null

  await supabase
    .from('booking_requests')
    .update({ business_patient_id: ensured.id })
    .eq('id', bookingId)
    .eq('business_id', businessId)
    .is('business_patient_id', null)

  return { id: ensured.id, created: ensured.created }
}

/**
 * Fluxo público (anon): vincula paciente canônico via service role.
 * Sempre tenta criar/vincular — não depende de cidade no formulário.
 */
export async function ensurePublicBookingBusinessPatientLinked(
  bookingId: string,
  businessId: string,
  patientPhone: string,
  patientName: string,
): Promise<LinkedBusinessPatientResult | null> {
  if (!bookingId || !businessId) return null

  const name = normalizePatientDisplayName(patientName)
  const phoneDigits = normalizePhoneDigits(patientPhone)
  const normalizedName = normalizePatientNameForKey(name)
  if (!name || !phoneDigits || !normalizedName) return null

  const admin = createAdminClient()

  const { data: existingBooking } = await admin
    .from('booking_requests')
    .select('business_patient_id')
    .eq('id', bookingId)
    .eq('business_id', businessId)
    .maybeSingle()

  if (typeof existingBooking?.business_patient_id === 'string') {
    return { id: existingBooking.business_patient_id, created: false }
  }

  const { data: alias } = await admin
    .from('patient_identity_aliases')
    .select('business_patient_id')
    .eq('business_id', businessId)
    .eq('phone_digits', phoneDigits)
    .eq('normalized_name', normalizedName)
    .maybeSingle()

  let patientId =
    typeof alias?.business_patient_id === 'string' ? alias.business_patient_id : null
  let created = false

  if (!patientId) {
    const { data: createdRow, error: createErr } = await admin
      .from('business_patients')
      .insert({
        business_id: businessId,
        canonical_name: name,
        canonical_phone: patientPhone.trim(),
      })
      .select('id')
      .single()
    if (createErr || !createdRow?.id) return null
    patientId = createdRow.id as string
    created = true
    await admin.from('patient_identity_aliases').insert({
      business_id: businessId,
      business_patient_id: patientId,
      phone_digits: phoneDigits,
      normalized_name: normalizedName,
      display_name: name,
      source: 'booking',
    })
  }

  await admin
    .from('booking_requests')
    .update({ business_patient_id: patientId })
    .eq('id', bookingId)
    .eq('business_id', businessId)
    .is('business_patient_id', null)

  return { id: patientId, created }
}
