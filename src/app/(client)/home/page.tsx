import { createClient } from '@/lib/db-client/server'
import { getAccountBusinessContext } from '@/lib/actions/account-context'
import { getPendingInvitesForUser, getPendingBusinessConnectionsForUser } from '@/lib/actions/professionals'
import { getPatientBookingsPartitioned, pickNextPatientBooking } from '@/lib/patient-bookings'
import { LinkedAccessPendingPanel } from '@/components/linked-access/LinkedAccessPendingPanel'
import { ClientHomeAside } from './_components/ClientHomeAside'
import { ClientHomeBusinesses } from './_components/ClientHomeBusinesses'
import { ClientHomeLinkedBusinesses } from './_components/ClientHomeLinkedBusinesses'
import { ClientHomeHero } from './_components/ClientHomeHero'
import { ClientHomeQuickActions } from './_components/ClientHomeQuickActions'

export default async function AppHomePage() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const [accountCtx, { active: activeBookings }, pendingInvites, connectionRequests] = await Promise.all([
    getAccountBusinessContext(),
    getPatientBookingsPartitioned(),
    getPendingInvitesForUser(),
    getPendingBusinessConnectionsForUser(),
  ])
  const businesses = accountCtx.ownedBusinesses
  const linkedBusinesses = accountCtx.allBusinesses.filter((b) => b.isOwned === false)
  const nextBooking = pickNextPatientBooking(activeBookings)
  const otherUpcoming = activeBookings.filter((r) => r.id !== nextBooking?.id).slice(0, 2)

  const displayName =
    user?.user_metadata?.full_name ??
    user?.email?.split('@')[0] ??
    'Usuário'

  const firstName = displayName.split(' ')[0]

  return (
    <div className="space-y-5 pb-4 sm:space-y-6 sm:pb-6">
      <ClientHomeHero
        firstName={firstName}
        upcomingCount={activeBookings.length}
        businessesCount={businesses.length + linkedBusinesses.length}
      />
      <LinkedAccessPendingPanel
        invites={pendingInvites}
        connectionRequests={connectionRequests}
      />
      <ClientHomeQuickActions />

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-[minmax(0,1.65fr)_minmax(280px,1fr)] xl:gap-6">
        <div className="space-y-5 sm:space-y-6">
          <ClientHomeBusinesses businesses={businesses} />
          <ClientHomeLinkedBusinesses businesses={linkedBusinesses} />
        </div>
        <ClientHomeAside nextBooking={nextBooking} otherUpcoming={otherUpcoming} />
      </div>
    </div>
  )
}
