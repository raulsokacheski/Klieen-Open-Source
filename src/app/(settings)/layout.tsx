import { redirect } from 'next/navigation'
import { createClient } from '@/lib/db-client/server'
import { getAdminUser, shouldShowAdminPanelNavLink } from '@/lib/admin-auth'
import { getAccountBusinessContext } from '@/lib/actions/account-context'
import { DashboardTopbar } from '@/components/DashboardTopbar'
import { SettingsBottomNav } from '@/app/(settings)/settings/SettingsBottomNav'
import { MobileNavProvider } from '@/components/dashboard/MobileNavContext'
import { MobileSidebarDrawer } from '@/components/dashboard/MobileSidebarDrawer'
import { SettingsSidebarNav } from '@/app/(settings)/settings/SettingsSidebarNav'
import { getPendingInvitesForUser, getPendingBusinessConnectionsForUser } from '@/lib/actions/professionals'

export default async function SettingsRootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    redirect('/login')
  }

  const [accountCtx, platformAdmin, pendingInvites, connectionRequests] = await Promise.all([
    getAccountBusinessContext(),
    getAdminUser(user.id),
    getPendingInvitesForUser(),
    getPendingBusinessConnectionsForUser(),
  ])
  const business = accountCtx.ownedBusiness
  const showAdminPanel = shouldShowAdminPanelNavLink(platformAdmin)
  const renderedAtMs = Date.now()

  return (
    <MobileNavProvider>
      <div className="flex h-[100dvh] flex-col overflow-hidden bg-surface dark:bg-surface">
        <DashboardTopbar
          userName={user.user_metadata?.full_name ?? user.email ?? 'Usuário'}
          userEmail={user.email ?? ''}
          businessName={business?.name}
          businesses={accountCtx.allBusinesses}
          currentBusinessId={accountCtx.currentBusinessId ?? undefined}
          renderedAtMs={renderedAtMs}
          showAdminPanel={showAdminPanel}
          notifications={pendingInvites}
          connectionRequests={connectionRequests}
        />

        <MobileSidebarDrawer title="Configurações">
          <div className="p-3">
            <SettingsSidebarNav />
          </div>
        </MobileSidebarDrawer>

        <main className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain p-4 pb-[calc(4.5rem+env(safe-area-inset-bottom,0px))] sm:p-8 lg:pb-8">
          {children}
        </main>
        <SettingsBottomNav />
      </div>
    </MobileNavProvider>
  )
}
