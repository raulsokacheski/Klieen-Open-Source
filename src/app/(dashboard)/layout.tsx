import { redirect } from 'next/navigation'
import { cookies } from 'next/headers'
import { getAdminUser, shouldShowAdminPanelNavLink } from '@/lib/admin-auth'
import { getServerUser } from '@/lib/auth/server-user'
import { getAccountBusinessContext } from '@/lib/actions/account-context'
import { getBSetupWizardContext } from '@/lib/actions/b-setup-wizard'
import { isBusinessSetupComplete } from '@/lib/b-setup-wizard/steps'
import { getActiveSession, getOpenBookingRequestNotifications } from '@/lib/actions/booking-request'
import { getProfessionals, getPendingInvitesForUser, getPendingBusinessConnectionsForUser } from '@/lib/actions/professionals'
import { DashboardTopbar } from '@/components/DashboardTopbar'
import { ActiveSessionReturnFab } from '@/components/atendimento/ActiveSessionReturnFab'
import { ProfessionalFilterProvider } from './ProfessionalFilterContext'
import { LinkedDelegationNavProvider } from './LinkedDelegationNavContext'
import { PDashboardNavCountsProvider } from './PDashboardNavCountsContext'
import { getPDashboardScope, professionalsForPDashboard } from '@/lib/dashboard/p-dashboard-scope'
import {
  resolveSelectedProfessionalId,
  SELECTED_PROFESSIONAL_COOKIE,
} from '@/lib/dashboard/selected-professional-filter'
import { buildPDashboardDataScope } from '@/lib/dashboard/p-dashboard-operational-scope'
import { DashboardMainWrapper } from './DashboardMainWrapper'
import { ProfessionalDashboardSidebarPanel } from './ProfessionalDashboardSidebarPanel'
import { MobileNavProvider } from '@/components/dashboard/MobileNavContext'
import { MobileSidebarDrawer } from '@/components/dashboard/MobileSidebarDrawer'
import { PDashboardBottomNav } from './PDashboardBottomNav'
import { MobileCapacitorShell } from '@/components/mobile/MobileCapacitorShell'
import { DashboardLiveRefresh } from '@/components/dashboard/DashboardLiveRefresh'
import { PlanExpirationBannerGate } from '@/components/plans/PlanExpirationBannerGate'
import { getCachedBusinessPlanSnapshot } from '@/lib/plans/cached-dashboard-plan'
import { PlanCapabilitiesProvider } from '@/components/plans/PlanCapabilitiesContext'
import Link from 'next/link'
import { Eye, Bell, Building2, Clock, ArrowLeft } from 'lucide-react'
import { WhatsAppDisconnectLoginPrompt } from '@/components/dashboard/WhatsAppDisconnectLoginPrompt'
import { SESSION_STARTED_COOKIE } from '@/lib/auth/session-lifetime'
import { withTiming } from '@/lib/monitoring/instrument'
import {
  getCachedPendingBookingRequestsCount,
  getCachedWaitingCheckInCount,
} from '@/lib/dashboard/cached-nav-counts'
import { hasUnreadChangelog } from '@/lib/actions/product-changelog'

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const user = await getServerUser()

  if (!user) {
    redirect('/login')
  }

  const platformAdmin = await getAdminUser(user.id)
  const showAdminPanel = shouldShowAdminPanelNavLink(platformAdmin)
  const userName = user.user_metadata?.full_name ?? user.email ?? 'Usuário'
  const userEmail = user.email ?? ''

  const accountCtx = await withTiming('layout:getAccountBusinessContext', () =>
    getAccountBusinessContext(),
  )
  const { ownedBusiness: business } = accountCtx

  // No business context: check for pending invites/connection requests before redirecting
  if (!accountCtx.ownedBusiness && !accountCtx.linkedProf) {
    const [pendingInvites, connectionRequests] = await Promise.all([
      getPendingInvitesForUser(),
      getPendingBusinessConnectionsForUser(),
    ])
    const connectedUnassigned = accountCtx.connectedUnassigned

    // Connected to a business but not yet assigned to a professional
    if (connectedUnassigned) {
      const renderedAtMs = Date.now()
      return (
        <div className="h-[100dvh] overflow-hidden flex flex-col bg-surface dark:bg-surface">
          <DashboardTopbar
            userName={userName}
            userEmail={userEmail}
            renderedAtMs={renderedAtMs}
            showAdminPanel={showAdminPanel}
            connectionRequests={connectionRequests}
            businesses={[{
              id: connectedUnassigned.businessId,
              name: connectedUnassigned.businessName,
              city: connectedUnassigned.businessCity ?? '',
              state: connectedUnassigned.businessState ?? '',
              avatar_url: connectedUnassigned.businessAvatarUrl,
            }]}
            currentBusinessId={connectedUnassigned.businessId}
          />
          <div className="flex-1 overflow-y-auto flex items-center justify-center px-4">
            <div className="w-full max-w-md">
              <div className="rounded-3xl border border-outline-variant/30 bg-surface-container-lowest dark:bg-surface-container-lowest shadow-ambient p-8 text-center">
                <div className="relative w-20 h-20 mx-auto mb-6">
                  <div className="w-20 h-20 rounded-2xl bg-tertiary/10 dark:bg-tertiary/15 flex items-center justify-center">
                    <Building2 className="w-9 h-9 text-tertiary dark:text-tertiary" />
                  </div>
                  <div className="absolute -bottom-2 -right-2 w-8 h-8 rounded-xl bg-secondary-container dark:bg-secondary-container flex items-center justify-center shadow-sm">
                    <Clock className="w-4 h-4 text-on-secondary-container dark:text-on-secondary-container" />
                  </div>
                </div>
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-tertiary/10 dark:bg-tertiary/15 mb-4">
                  <Building2 className="w-3 h-3 text-tertiary dark:text-tertiary" />
                  <span className="text-xs font-semibold text-tertiary dark:text-tertiary">
                    {connectedUnassigned.businessName}
                  </span>
                </div>
                <h2 className="text-xl font-bold text-on-surface dark:text-on-surface mb-3">
                  Aguardando atribuição ao profissional
                </h2>
                <p className="text-sm text-on-surface-variant dark:text-on-surface-variant leading-relaxed mb-6">
                  Sua conta foi conectada ao negócio{' '}
                  <strong className="text-on-surface dark:text-on-surface">{connectedUnassigned.businessName}</strong>,
                  mas o responsável ainda não atribuiu você a nenhum profissional.
                  Assim que a atribuição for feita, você terá acesso ao painel profissional.
                </p>
                <div className="rounded-2xl bg-surface-container dark:bg-surface-container p-4 text-left mb-6">
                  <p className="text-xs font-bold uppercase tracking-wider text-on-surface-variant dark:text-on-surface-variant mb-3">
                    O que acontece a seguir
                  </p>
                  <ol className="space-y-2">
                    <li className="flex items-start gap-2 text-sm text-on-surface-variant dark:text-on-surface-variant">
                      <span className="w-5 h-5 rounded-full bg-primary/15 dark:bg-primary/20 flex items-center justify-center text-[10px] font-bold text-primary dark:text-primary shrink-0 mt-0.5">1</span>
                      Conexão aceita com sucesso
                    </li>
                    <li className="flex items-start gap-2 text-sm text-on-surface-variant dark:text-on-surface-variant">
                      <span className="w-5 h-5 rounded-full bg-secondary/15 dark:bg-secondary/20 flex items-center justify-center text-[10px] font-bold text-secondary dark:text-secondary shrink-0 mt-0.5">2</span>
                      O dono do negócio precisa atribuir seu perfil a um profissional
                    </li>
                    <li className="flex items-start gap-2 text-sm text-on-surface-variant dark:text-on-surface-variant">
                      <span className="w-5 h-5 rounded-full bg-tertiary/15 dark:bg-tertiary/20 flex items-center justify-center text-[10px] font-bold text-tertiary dark:text-tertiary shrink-0 mt-0.5">3</span>
                      Você receberá acesso completo ao painel
                    </li>
                  </ol>
                </div>
                <Link
                  href="/home"
                  className="inline-flex items-center gap-2 text-sm font-medium text-on-surface-variant dark:text-on-surface-variant hover:text-primary dark:hover:text-primary transition-colors"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Voltar ao início
                </Link>
              </div>
            </div>
          </div>
        </div>
      )
    }

    if (pendingInvites.length === 0 && connectionRequests.length === 0) {
      // No business, no invite, no connection — show a "no access" page instead of redirecting
      const renderedAtMs = Date.now()
      return (
        <div className="h-[100dvh] overflow-hidden flex flex-col bg-surface dark:bg-surface">
          <DashboardTopbar
            userName={userName}
            userEmail={userEmail}
            renderedAtMs={renderedAtMs}
            showAdminPanel={showAdminPanel}
          />
          <div className="flex-1 overflow-y-auto flex items-center justify-center px-4">
            <div className="w-full max-w-md">
              <div className="rounded-3xl border border-outline-variant/30 bg-surface-container-lowest dark:bg-surface-container-lowest shadow-ambient p-8 text-center">
                <div className="w-20 h-20 rounded-2xl bg-surface-container dark:bg-surface-container flex items-center justify-center mx-auto mb-6">
                  <Eye className="w-9 h-9 text-on-surface-variant dark:text-on-surface-variant" />
                </div>
                <h2 className="text-xl font-bold text-on-surface dark:text-on-surface mb-3">
                  Sem acesso ao painel profissional
                </h2>
                <p className="text-sm text-on-surface-variant dark:text-on-surface-variant leading-relaxed mb-6">
                  Sua conta ainda não está vinculada a nenhum negócio. Crie um negócio ou aguarde um convite de conexão.
                </p>
                <Link
                  href="/home"
                  className="inline-flex items-center gap-2 text-sm font-medium text-on-surface-variant dark:text-on-surface-variant hover:text-primary dark:hover:text-primary transition-colors"
                >
                  <ArrowLeft className="w-4 h-4" />
                  Voltar ao início
                </Link>
              </div>
            </div>
          </div>
        </div>
      )
    }

    // User has a pending invite or connection request — show minimal layout
    const renderedAtMs = Date.now()
    return (
      <div className="h-[100dvh] overflow-hidden flex flex-col bg-surface dark:bg-surface">
        <DashboardTopbar
          userName={userName}
          userEmail={userEmail}
          renderedAtMs={renderedAtMs}
          showAdminPanel={showAdminPanel}
          notifications={pendingInvites}
          connectionRequests={connectionRequests}
        />
        <div className="flex-1 overflow-y-auto flex items-center justify-center px-4">
          <div className="text-center max-w-sm">
            <div className="w-14 h-14 rounded-2xl bg-primary/10 dark:bg-primary/15 flex items-center justify-center mx-auto mb-5">
              <Bell className="w-6 h-6 text-primary dark:text-primary" />
            </div>
            <h2 className="text-xl font-bold text-on-surface dark:text-on-surface mb-2">
              Convite aguardando resposta
            </h2>
            <p className="text-sm text-on-surface-variant dark:text-on-surface-variant leading-relaxed">
              Você recebeu um convite ou pedido de conexão. Use o pop-up na tela ou o sino de notificações para aceitar ou recusar.
            </p>
          </div>
        </div>
      </div>
    )
  }

  const { isLinkedProfessional, actingAsLinked } = accountCtx
  const linkedProfContext = accountCtx.linkedProf

  const businessId =
    actingAsLinked && linkedProfContext
      ? linkedProfContext.businessId
      : business?.id ?? linkedProfContext?.businessId

  if (!businessId) redirect('/home/register-business')

  if (business && !isLinkedProfessional && !actingAsLinked) {
    const setupCtx = await getBSetupWizardContext()
    if (setupCtx && !isBusinessSetupComplete(setupCtx.counts)) {
      redirect('/b/dashboard/configuracao-inicial?setup=required')
    }
  }

  const pScope = await withTiming('layout:getPDashboardScope', () => getPDashboardScope())

  const isSecretariado = Boolean(linkedProfContext?.is_temp)

  const teamProfessionalsPromise =
    pScope && !pScope.isSecretariado && !pScope.isLinkedProfessional
      ? getProfessionals()
      : Promise.resolve([])

  const [activeSession, teamProfessionals, pendingInvites, connectionRequests, bookingNotifications, unreadChangelog] =
    await Promise.all([
      getActiveSession(),
      teamProfessionalsPromise,
      getPendingInvitesForUser(),
      getPendingBusinessConnectionsForUser(),
      getOpenBookingRequestNotifications(),
      hasUnreadChangelog(user.id),
    ])

  const professionals = pScope ? professionalsForPDashboard(pScope, teamProfessionals) : []
  const cookieStore = await cookies()
  const cookieSelectedProfId = cookieStore.get(SELECTED_PROFESSIONAL_COOKIE)?.value ?? null
  const navCountsScope = pScope
    ? buildPDashboardDataScope(pScope, teamProfessionals, cookieSelectedProfId).dataScope
    : null
  const initialSelectedProfId = isSecretariado
    ? resolveSelectedProfessionalId(professionals, cookieSelectedProfId)
    : !isLinkedProfessional
      ? resolveSelectedProfessionalId(professionals, cookieSelectedProfId)
      : null
  const renderedAtMs = Date.now()
  const sessionStartedAt = (await cookies()).get(SESSION_STARTED_COOKIE)?.value ?? null
  const isBusinessOwnerSession = Boolean(business && !isLinkedProfessional && !actingAsLinked)

  const businessPlan = await getCachedBusinessPlanSnapshot(businessId)

  const [waitingCheckInCount, pendingRequestsCount] = navCountsScope
    ? await Promise.all([
        getCachedWaitingCheckInCount(navCountsScope),
        getCachedPendingBookingRequestsCount(navCountsScope),
      ])
    : [0, 0]

  const sidebarPlan = !actingAsLinked
    ? { name: businessPlan.name, slug: businessPlan.slug }
    : null

  const allBusinesses = accountCtx.allBusinesses

  const displayBusiness =
    actingAsLinked && linkedProfContext
      ? {
          id: linkedProfContext.businessId,
          name: linkedProfContext.businessName,
          slug: linkedProfContext.businessSlug,
        }
      : business ?? {
          id: linkedProfContext!.businessId,
          name: linkedProfContext!.businessName,
          slug: linkedProfContext!.businessSlug,
        }

  const delegationNavValue = {
    isLinkedProfessional,
    isTempProfessional: isLinkedProfessional ? linkedProfContext!.is_temp : false,
    secretariadoPermissions:
      isLinkedProfessional && linkedProfContext!.is_temp ? linkedProfContext!.permissions : null,
  }

  const linkedProfessionalIdentity =
    isLinkedProfessional && linkedProfContext && !isSecretariado
      ? {
          name: linkedProfContext.professionalName,
          specialty: linkedProfContext.specialty,
          avatarUrl: linkedProfContext.avatarUrl,
        }
      : null

  return (
    <PlanCapabilitiesProvider plan={businessPlan}>
    {isBusinessOwnerSession ? (
      <WhatsAppDisconnectLoginPrompt
        userId={user.id}
        businessId={businessId}
        sessionStartedAt={sessionStartedAt}
        enabled
      />
    ) : null}
    <MobileNavProvider>
    <ProfessionalFilterProvider
      professionals={professionals}
      lockedProfId={isLinkedProfessional && !isSecretariado ? linkedProfContext!.professionalId : null}
      initialSelectedProfId={initialSelectedProfId}
    >
    <LinkedDelegationNavProvider value={delegationNavValue}>
    <PDashboardNavCountsProvider value={{ waitingCheckInCount, pendingRequestsCount }}>
    <div
      id="dashboard-layout-shell"
      className="h-[100dvh] overflow-hidden flex bg-surface-container-low dark:bg-surface-container-low"
    >
      {/* ── SIDEBAR ── */}
      <aside
        id="dashboard-desktop-sidebar"
        data-compact="false"
        className="dashboard-sidebar group/sidebar-shell hidden md:flex w-64 data-[compact=true]:w-20 shrink-0 h-[100dvh] overflow-hidden flex-col bg-white dark:bg-surface-container-low border-r border-outline-variant/20 transition-[width] duration-200 relative"
      >
        <div className="w-1 shrink-0 self-stretch bg-secondary/60 dark:bg-secondary/40 rounded-full absolute left-0 top-4 bottom-4" />
        <ProfessionalDashboardSidebarPanel
          displayBusiness={displayBusiness}
          isLinkedProfessional={isLinkedProfessional}
          isSecretariado={isSecretariado}
          linkedProfessional={linkedProfessionalIdentity}
          showCompactToggle
          planName={sidebarPlan?.name}
          planSlug={sidebarPlan?.slug}
          secretariadoPermissions={isSecretariado ? linkedProfContext!.permissions : null}
          unreadChangelog={unreadChangelog}
        />
      </aside>

      <MobileSidebarDrawer
        title={isSecretariado ? 'Painel Secretariado' : 'Painel Profissional'}
        panelClassName="bg-white dark:bg-surface-container-low"
      >
        <ProfessionalDashboardSidebarPanel
          displayBusiness={displayBusiness}
          isLinkedProfessional={isLinkedProfessional}
          isSecretariado={isSecretariado}
          linkedProfessional={linkedProfessionalIdentity}
          showCompactToggle={false}
          embeddedInDrawer
          planName={sidebarPlan?.name}
          planSlug={sidebarPlan?.slug}
          secretariadoPermissions={isSecretariado ? linkedProfContext!.permissions : null}
          unreadChangelog={unreadChangelog}
        />
      </MobileSidebarDrawer>

      {/* ── MAIN ── */}
      <div className="flex-1 min-w-0 h-[100dvh] overflow-hidden flex flex-col">
        <DashboardTopbar
          userName={user.user_metadata?.full_name ?? user.email ?? 'Usuário'}
          userEmail={user.email ?? ''}
          businessName={displayBusiness.name}
          businessSlug={displayBusiness.slug}
          businesses={allBusinesses}
          currentBusinessId={accountCtx.currentBusinessId ?? displayBusiness.id}
          activeSession={activeSession}
          renderedAtMs={renderedAtMs}
          showAdminPanel={showAdminPanel}
          notifications={pendingInvites}
          connectionRequests={connectionRequests}
          bookingNotifications={bookingNotifications}
          linkedProfessional={linkedProfessionalIdentity}
          showNotificationStatus
          notificationStatusVariant="professional"
        />
        <DashboardMainWrapper>
          <PlanExpirationBannerGate />
          {children}
        </DashboardMainWrapper>
        <PDashboardBottomNav />
        {activeSession ? <ActiveSessionReturnFab session={activeSession} /> : null}
      </div>
    </div>
    <DashboardLiveRefresh />
    <MobileCapacitorShell />
    </PDashboardNavCountsProvider>
    </LinkedDelegationNavProvider>
    </ProfessionalFilterProvider>
    </MobileNavProvider>
    </PlanCapabilitiesProvider>
  )
}


