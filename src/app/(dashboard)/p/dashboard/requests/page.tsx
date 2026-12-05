import { redirect } from 'next/navigation'
import { getBookingRequestsInDateRange } from '@/lib/actions/booking-request'
import { getProfessionalAutoAcceptMap } from '@/lib/actions/professionals'
import { getPDashboardOperationalScope } from '@/lib/dashboard/p-dashboard-operational-scope'
import { redirectIfSecretariadoModuleDenied } from '@/lib/dashboard/p-dashboard-route-guards'
import { DashboardPageContainer } from '@/components/dashboard/DashboardPageContainer'
import { RequestsPanel } from './RequestsPanel'
import { dashboardBookingDateRange } from '@/lib/booking/dashboard-booking-range'

export const metadata = { title: 'Solicitações — KLIEEN' }

export default async function RequestsPage() {
  const operational = await getPDashboardOperationalScope()
  if (!operational) redirect('/home/register-business')
  redirectIfSecretariadoModuleDenied(operational.scope, 'p_requests')

  const { scope, dataScope, effectiveProfessionalId } = operational
  const { businessId, isSecretariado, linkedProf } = scope
  const assistedProfIds = isSecretariado
    ? linkedProf!.assistedProfessionals.map((p) => p.id)
    : []
  const allowedLocationIds = dataScope.locationIds

  const bookingRange = dashboardBookingDateRange()

  const [requests, autoAcceptByProfessionalId] = await Promise.all([
    getBookingRequestsInDateRange({
      businessId,
      professionalId: dataScope.professionalId,
      professionalIds: dataScope.professionalIds,
      locationIds: allowedLocationIds,
      dateFrom: bookingRange.dateFrom,
      dateTo: bookingRange.dateTo,
      statuses: ['pending', 'contacted'],
      includeConfirmationStatus: true,
    }),
    isSecretariado
      ? getProfessionalAutoAcceptMap(businessId).then((map) => {
          const filtered: Record<string, boolean> = {}
          for (const id of assistedProfIds) {
            if (id in map) filtered[id] = map[id]
          }
          return filtered
        })
      : linkedProf
        ? Promise.resolve({ [linkedProf.professionalId]: linkedProf.auto_accept_requests })
        : scope.ownedBusiness && effectiveProfessionalId
          ? getProfessionalAutoAcceptMap(businessId).then((map) => {
              const enabled = map[effectiveProfessionalId]
              return enabled != null
                ? { [effectiveProfessionalId]: enabled }
                : { [effectiveProfessionalId]: false }
            })
          : Promise.resolve({}),
  ])

  const openRequests = requests.filter(
    (request) => request.status === 'pending' || request.status === 'contacted',
  )

  return (
    <DashboardPageContainer>
      <RequestsPanel
        requests={openRequests}
        initialAutoAcceptByProfessionalId={autoAcceptByProfessionalId}
      />
    </DashboardPageContainer>
  )
}
