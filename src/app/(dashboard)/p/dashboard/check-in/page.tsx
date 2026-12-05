import { getCheckInPageBookings } from '@/lib/actions/booking-request'
import { getPDashboardOperationalScope } from '@/lib/dashboard/p-dashboard-operational-scope'
import { redirectIfSecretariadoModuleDenied } from '@/lib/dashboard/p-dashboard-route-guards'
import { redirect } from 'next/navigation'
import { DashboardPageContainer } from '@/components/dashboard/DashboardPageContainer'
import { CheckInPageClient } from './CheckInPageClient'

export const metadata = { title: 'Check-in — KLIEEN' }

export default async function CheckInPage() {
  const operational = await getPDashboardOperationalScope()
  if (!operational) redirect('/home/register-business')
  redirectIfSecretariadoModuleDenied(operational.scope, 'p_check_in')

  const bookings = await getCheckInPageBookings(operational.dataScope)

  return (
    <DashboardPageContainer>
      <CheckInPageClient initialBookings={bookings} />
    </DashboardPageContainer>
  )
}
