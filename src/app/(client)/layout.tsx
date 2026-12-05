import { redirect } from 'next/navigation'
import { createClient } from '@/lib/db-client/server'
import { getAdminUser, shouldShowAdminPanelNavLink } from '@/lib/admin-auth'
import { getAccountBusinessContext } from '@/lib/actions/account-context'
import { DashboardTopbar } from '@/components/DashboardTopbar'
import { getPendingInvitesForUser, getPendingBusinessConnectionsForUser } from '@/lib/actions/professionals'
import { ClientBottomNav } from './ClientBottomNav'
import { ClientSidebarNav } from './ClientSidebarNav'
import { MobileNavProvider } from '@/components/dashboard/MobileNavContext'
import { MobileSidebarDrawer } from '@/components/dashboard/MobileSidebarDrawer'
import { MobileCapacitorShell } from '@/components/mobile/MobileCapacitorShell'
export default async function AppLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const platformAdmin = await getAdminUser(user.id)
  const showAdminPanel = shouldShowAdminPanelNavLink(platformAdmin)

  const [accountCtx, pendingInvites, connectionRequests] = await Promise.all([
    getAccountBusinessContext(),
    getPendingInvitesForUser(),
    getPendingBusinessConnectionsForUser(),
  ])
  const renderedAtMs = Date.now()

  const { ownedBusiness: business, linkedProf, allBusinesses } = accountCtx
  const showProfessionalPanel = accountCtx.ownedBusinesses.length > 0 || !!linkedProf

  return (
    <MobileNavProvider>
      <div className="flex h-[100dvh] flex-col overflow-hidden bg-background">
        <DashboardTopbar
          userName={user.user_metadata?.full_name ?? user.email ?? 'Usuário'}
          userEmail={user.email ?? ''}
          businesses={allBusinesses}
          currentBusinessId={accountCtx.currentBusinessId ?? undefined}
          renderedAtMs={renderedAtMs}
          showAdminPanel={showAdminPanel}
          notifications={pendingInvites}
          connectionRequests={connectionRequests}
        />

        <MobileSidebarDrawer title="Menu" hideFrom="lg">
          <div className="p-3">
            <ClientSidebarNav showProfessionalPanel={showProfessionalPanel} embedded />
          </div>
        </MobileSidebarDrawer>

        <div className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain">
          <div className="mx-auto w-full max-w-7xl px-3 py-4 sm:px-6 sm:py-6 lg:px-8 lg:py-8">
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-[248px_minmax(0,1fr)] lg:gap-8">
              <aside className="hidden lg:block">
                <ClientSidebarNav showProfessionalPanel={showProfessionalPanel} />
              </aside>

              <main className="min-w-0 pb-[calc(4.75rem+env(safe-area-inset-bottom,0px))] lg:pb-0">
                {children}
              </main>
            </div>
          </div>
        </div>

        <ClientBottomNav
          showProfessionalPanel={showProfessionalPanel}
          pendingInviteCount={pendingInvites.length + connectionRequests.length}
        />
      </div>
      <MobileCapacitorShell />
    </MobileNavProvider>
  )
}
