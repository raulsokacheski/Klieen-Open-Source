import 'server-only'

import type { createClient } from '@/lib/db-client/server'
import type { SaveClinicalFichaInput } from '@/lib/clinical-documents/db-types'
import { assertBusinessPatientInBusiness } from '@/lib/clinical-documents/clinical-write-targets'
import { normalizePhoneDigits } from '@/lib/patients/business-patient'

/*
 * Resolve o paciente canônico de uma ficha nova. Recebe `businessId` do chamador: só para
 * código de servidor que já validou o atendimento contra a sessão. Nunca 'use server'.
 */

type SessionClient = Awaited<ReturnType<typeof createClient>>

const PATIENT_DATA_HIDDEN_PHONE = 'Dados ocultados pelo paciente'

function isUsablePatientPhone(phone: string | null | undefined): boolean {
  const trimmed = String(phone ?? '').trim()
  if (!trimmed || trimmed === PATIENT_DATA_HIDDEN_PHONE) return false
  return Boolean(normalizePhoneDigits(trimmed))
}

function patientFieldFromPayload(payload: Record<string, unknown>, field: 'fullName' | 'phone'): string {
  const patient = payload.patient
  if (!patient || typeof patient !== 'object') return ''
  const value = (patient as Record<string, unknown>)[field]
  return typeof value === 'string' ? value.trim() : ''
}

async function linkBookingPatient(
  supabase: SessionClient,
  businessId: string,
  bookingId: string | null | undefined,
  businessPatientId: string,
) {
  if (!bookingId) return
  await supabase
    .from('booking_requests')
    .update({ business_patient_id: businessPatientId })
    .eq('id', bookingId)
    .eq('business_id', businessId)
}

async function ensurePatientForFicha(
  supabase: SessionClient,
  businessId: string,
  bookingId: string | null | undefined,
  patientPhone: string,
  patientName: string,
  contactPhoneAvailable: boolean,
): Promise<{ id: string } | { error: string }> {
  const { ensureBusinessPatient } = await import('@/lib/patients/business-patient-identity')
  const ensured = contactPhoneAvailable
    ? await ensureBusinessPatient(businessId, patientPhone, patientName, 'booking')
    : await ensureBusinessPatient(businessId, '', patientName, 'booking', {
        contactPhoneAvailable: false,
      })
  if ('error' in ensured) return { error: ensured.error }
  await linkBookingPatient(supabase, businessId, bookingId, ensured.id)
  return { id: ensured.id }
}

export async function resolveBusinessPatientIdForFicha(
  supabase: SessionClient,
  businessId: string,
  input: SaveClinicalFichaInput,
): Promise<{ id: string } | { error: string }> {
  if (input.businessPatientId) {
    const patientGate = await assertBusinessPatientInBusiness(businessId, input.businessPatientId)
    return patientGate ?? { id: input.businessPatientId }
  }

  let patientName =
    String(input.patientName ?? '').trim() || patientFieldFromPayload(input.payload, 'fullName')
  let patientPhone =
    String(input.patientPhone ?? '').trim() || patientFieldFromPayload(input.payload, 'phone')
  /** false = agendamento marcado como sem telefone — permite salvar ficha só com nome. */
  let contactPhoneAvailable = true

  if (input.bookingId) {
    const { data: booking } = await supabase
      .from('booking_requests')
      .select('patient_phone, patient_name, business_patient_id, contact_phone_available')
      .eq('id', input.bookingId)
      .eq('business_id', businessId)
      .maybeSingle()

    if (booking?.business_patient_id) {
      return { id: booking.business_patient_id as string }
    }

    if (!patientName) patientName = String(booking?.patient_name ?? '').trim()
    if (!patientPhone) patientPhone = String(booking?.patient_phone ?? '').trim()
    contactPhoneAvailable = booking?.contact_phone_available !== false

    const phoneOk = isUsablePatientPhone(patientPhone)
    const canLinkWithoutPhone = booking?.contact_phone_available === false
    if (patientName && (phoneOk || canLinkWithoutPhone)) {
      const { ensureBookingBusinessPatientLinkedForBusiness } = await import(
        '@/lib/patients/booking-patient-link'
      )
      const linked = await ensureBookingBusinessPatientLinkedForBusiness(
        input.bookingId,
        businessId,
        phoneOk ? patientPhone : '',
        patientName,
        phoneOk && contactPhoneAvailable,
      )
      if (linked) return { id: linked }
    }
  }

  if (isUsablePatientPhone(patientPhone) && patientName) {
    return ensurePatientForFicha(supabase, businessId, input.bookingId, patientPhone, patientName, true)
  }

  if (!contactPhoneAvailable && patientName) {
    return ensurePatientForFicha(supabase, businessId, input.bookingId, '', patientName, false)
  }

  if (
    patientPhone === PATIENT_DATA_HIDDEN_PHONE ||
    String(input.patientPhone ?? '').trim() === PATIENT_DATA_HIDDEN_PHONE
  ) {
    return {
      error:
        'Cadastre o telefone do paciente neste agendamento antes de salvar a ficha clínica.',
    }
  }

  return {
    error:
      'Não foi possível salvar a ficha sem identificar o paciente. Verifique o nome do agendamento (e o telefone, se houver).',
  }
}
