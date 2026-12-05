import 'server-only'

import { createAdminClient } from '@/lib/db-client/admin'
import type { createClient } from '@/lib/db-client/server'
import {
  assertOperationalBookingRowAllowed,
  type OperationalCallerCtx,
} from '@/lib/dashboard/operational-booking-scope'
import {
  CLINICAL_PROFESSIONAL_DENIED,
  assertClinicalWriteScope,
} from '@/lib/clinical-documents/clinical-write-auth'

/*
 * Confere ids vindos do cliente (profissional, paciente, atendimento) contra o contexto
 * operacional já resolvido da sessão. O negócio é sempre `ctx.businessId`.
 */

type SessionClient = Awaited<ReturnType<typeof createClient>>

export const CLINICAL_BOOKING_DENIED = 'Atendimento não encontrado.'
export const CLINICAL_PATIENT_DENIED = 'Paciente não encontrado.'

export type ClinicalBookingTarget = {
  id: string
  professional_id: string | null
  location_id: string | null
  business_patient_id: string | null
  session_ended_at: string | null
}

/** Atendimento do negócio da sessão e dentro do escopo (profissional/unidade) do caller. */
export async function loadClinicalBookingInScope(
  supabase: SessionClient,
  ctx: OperationalCallerCtx,
  bookingId: string,
): Promise<{ booking: ClinicalBookingTarget } | { error: string }> {
  const { data } = await supabase
    .from('booking_requests')
    .select('id, professional_id, location_id, business_patient_id, session_ended_at')
    .eq('id', bookingId)
    .eq('business_id', ctx.businessId)
    .maybeSingle()

  const booking = data as ClinicalBookingTarget | null
  if (!booking || !assertOperationalBookingRowAllowed(ctx, booking).ok) {
    return { error: CLINICAL_BOOKING_DENIED }
  }
  return { booking }
}

/** Profissional permitido ao caller e cadastrado no negócio da sessão. */
export async function assertClinicalProfessionalInBusiness(
  ctx: OperationalCallerCtx,
  professionalId: string | null | undefined,
): Promise<{ error: string } | null> {
  const scopeGate = assertClinicalWriteScope(ctx, professionalId)
  if (scopeGate) return scopeGate

  const { data } = await createAdminClient()
    .from('business_professionals')
    .select('id')
    .eq('id', professionalId!.trim())
    .eq('business_id', ctx.businessId)
    .maybeSingle()

  return data ? null : { error: CLINICAL_PROFESSIONAL_DENIED }
}

/** Paciente canônico do negócio da sessão (só confere pertença; não devolve dados). */
export async function assertBusinessPatientInBusiness(
  businessId: string,
  businessPatientId: string | null | undefined,
): Promise<{ error: string } | null> {
  const id = businessPatientId?.trim()
  if (!id) return { error: CLINICAL_PATIENT_DENIED }

  const { data } = await createAdminClient()
    .from('business_patients')
    .select('id')
    .eq('id', id)
    .eq('business_id', businessId)
    .maybeSingle()

  return data ? null : { error: CLINICAL_PATIENT_DENIED }
}
