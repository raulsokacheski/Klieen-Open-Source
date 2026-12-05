import { redirect } from 'next/navigation'

import { getBookingRequestById } from '@/lib/actions/booking-request'
import { ensureBookingBusinessPatientLinkedForBusiness } from '@/lib/patients/booking-patient-link'
import { getPatientProntuarios } from '@/lib/actions/prontuario'
import {
  getProfessionalProntuarioSchemaIds,
  getCallerProfessionalIdInBusiness,
} from '@/lib/actions/professionals'
import { getCheckoutReturnReminderOptions } from '@/lib/actions/return-reminders'
import { loadClinicalEditorContextInScope } from '@/lib/clinical-documents/clinical-editor-context-load'
import { canUseClinicalPrescriptionInScope } from '@/lib/clinical-documents/clinical-schema-access'
import { operationalCallerFromDataScope } from '@/lib/dashboard/operational-booking-scope'
import { getPersonalInfoRegistrationSeed } from '@/lib/actions/prontuario'
import { getPDashboardOperationalScope } from '@/lib/dashboard/p-dashboard-operational-scope'
import type { PDashboardDataScope } from '@/lib/dashboard/p-dashboard-operational-scope'
import type { PDashboardScope } from '@/lib/dashboard/p-dashboard-scope'
import {
  redirectIfNoPDashboardScope,
  redirectSecretariadoIfRestricted,
} from '@/lib/dashboard/p-dashboard-route-guards'
import { AtendimentoClient } from '@/components/atendimento/AtendimentoClient'
import { createClient } from '@/lib/db-client/server'

export const metadata = { title: 'Atendimento — KLIEEN' }

function assertBookingInScope(
  scope: PDashboardScope,
  dataScope: PDashboardDataScope,
  booking: { business_id: string; professional_id: string | null },
): void {
  if (booking.business_id !== scope.businessId) {
    redirect('/p/dashboard')
  }

  if (
    dataScope.professionalId &&
    booking.professional_id &&
    booking.professional_id !== dataScope.professionalId
  ) {
    redirect('/p/dashboard')
  }

  if (dataScope.professionalIds?.length && booking.professional_id) {
    if (!dataScope.professionalIds.includes(booking.professional_id)) {
      redirect('/p/dashboard')
    }
  }
}

export default async function AtendimentoPage({
  params,
}: {
  params: Promise<{ bookingId: string }>
}) {
  const { bookingId } = await params
  if (!bookingId) redirect('/p/dashboard')

  const [operational, request] = await Promise.all([
    getPDashboardOperationalScope(),
    getBookingRequestById(bookingId),
  ])
  redirectIfNoPDashboardScope(operational?.scope ?? null)
  await redirectSecretariadoIfRestricted(operational!.scope)

  if (!request) redirect('/p/dashboard')

  const { scope, dataScope } = operational!

  assertBookingInScope(scope, dataScope, {
    business_id: request.business_id,
    professional_id: request.professional_id,
  })

  const isHiddenPatientPhone = request.patient_phone === 'Dados ocultados pelo paciente'
  const needsPatientLink =
    !request.business_patient_id &&
    !isHiddenPatientPhone &&
    Boolean(request.patient_phone && request.patient_name)

  const knownProfessionalId = request.professional_id ?? scope.professionalId ?? null

  const [linkedBusinessPatientId, callerProfessionalId] = await Promise.all([
    needsPatientLink
      ? ensureBookingBusinessPatientLinkedForBusiness(
          request.id,
          scope.businessId,
          request.patient_phone!,
          request.patient_name!,
        )
      : Promise.resolve(request.business_patient_id),
    knownProfessionalId
      ? Promise.resolve(null as string | null)
      : getCallerProfessionalIdInBusiness(scope.businessId),
  ])

  const businessPatientId = linkedBusinessPatientId ?? request.business_patient_id
  const sessionRequest =
    businessPatientId && businessPatientId !== request.business_patient_id
      ? { ...request, business_patient_id: businessPatientId }
      : request

  const sessionProfessionalId = knownProfessionalId ?? callerProfessionalId ?? null
  const clinicalCtx = operationalCallerFromDataScope(scope, dataScope)

  const allowedSchemaIdsPromise = sessionProfessionalId
    ? getProfessionalProntuarioSchemaIds(sessionProfessionalId)
    : Promise.resolve(null as string[] | null)

  const [
    prontuarios,
    returnReminderOptions,
    clinicalContextResult,
    personalSeed,
    canUseClinicalPrescriptionFlag,
    authUser,
  ] = await Promise.all([
    allowedSchemaIdsPromise.then((ids) =>
      getPatientProntuarios(
        sessionRequest.patient_phone,
        sessionRequest.patient_name,
        ids ?? undefined,
        sessionRequest.id,
      ),
    ),
    getCheckoutReturnReminderOptions(sessionProfessionalId),
    sessionProfessionalId
      ? loadClinicalEditorContextInScope(clinicalCtx, sessionProfessionalId, {
          locationId: sessionRequest.location_id,
        })
      : Promise.resolve({ context: null }),
    getPersonalInfoRegistrationSeed(
      sessionRequest.patient_phone,
      sessionRequest.patient_name,
      businessPatientId,
    ),
    sessionProfessionalId
      ? canUseClinicalPrescriptionInScope(clinicalCtx, sessionProfessionalId)
      : Promise.resolve(false),
    createClient().then((supabase) => supabase.auth.getUser()),
  ])

  return (
    <AtendimentoClient
      request={sessionRequest}
      sessionProfessionalId={sessionProfessionalId}
      prontuarios={prontuarios}
      businessId={scope.businessId}
      returnReminderOptions={returnReminderOptions}
      clinicalEditorContext={clinicalContextResult.context ?? null}
      patientBirthDate={personalSeed.birthdate?.slice(0, 10) ?? null}
      patientOccupation={null}
      patientCity={personalSeed.city?.trim() || null}
      patientCpf={personalSeed.cpf?.trim() || null}
      canUseClinicalPrescription={canUseClinicalPrescriptionFlag}
      isSecretariado={scope.isSecretariado}
      callerUserId={authUser.data.user?.id ?? null}
    />
  )
}
