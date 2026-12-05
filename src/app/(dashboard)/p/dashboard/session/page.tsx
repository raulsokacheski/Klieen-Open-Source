import { redirect } from 'next/navigation'
import { getBookingRequestById } from '@/lib/actions/booking-request'
import { ensureBookingBusinessPatientLinkedForBusiness } from '@/lib/patients/booking-patient-link'
import { getPDashboardOperationalScope } from '@/lib/dashboard/p-dashboard-operational-scope'
import type { PDashboardDataScope } from '@/lib/dashboard/p-dashboard-operational-scope'
import type { PDashboardScope } from '@/lib/dashboard/p-dashboard-scope'
import {
  redirectIfNoPDashboardScope,
  redirectSecretariadoIfRestricted,
} from '@/lib/dashboard/p-dashboard-route-guards'
import {
  clientKeyFromBooking,
  patientWorkspaceUrl,
} from '@/lib/patients/patient-workspace-url'

export const metadata = { title: 'Agendamento — KLIEEN' }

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

/** Legado: `/session?id=` redireciona para a página unificada do paciente. */
export default async function SessionPage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string }>
}) {
  const { id } = await searchParams
  if (!id) redirect('/p/dashboard')

  const operational = await getPDashboardOperationalScope()
  redirectIfNoPDashboardScope(operational?.scope ?? null)
  await redirectSecretariadoIfRestricted(operational!.scope)

  const { scope, dataScope } = operational!
  const request = await getBookingRequestById(id)
  if (!request) redirect('/p/dashboard')

  assertBookingInScope(scope, dataScope, {
    business_id: request.business_id,
    professional_id: request.professional_id,
  })

  let businessPatientId = request.business_patient_id
  const isHiddenPatientPhone = request.patient_phone === 'Dados ocultados pelo paciente'
  if (
    !businessPatientId &&
    !isHiddenPatientPhone &&
    request.patient_phone &&
    request.patient_name
  ) {
    businessPatientId = await ensureBookingBusinessPatientLinkedForBusiness(
      request.id,
      scope.businessId,
      request.patient_phone,
      request.patient_name,
    )
  }

  const booking =
    businessPatientId && businessPatientId !== request.business_patient_id
      ? { ...request, business_patient_id: businessPatientId }
      : request

  redirect(
    patientWorkspaceUrl({
      clientKey: clientKeyFromBooking(booking),
      bookingId: booking.id,
    }),
  )
}
