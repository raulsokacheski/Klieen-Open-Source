import { redirect } from 'next/navigation'
import { cookies } from 'next/headers'
import { getAdminUser, shouldShowAdminPanelNavLink } from '@/lib/admin-auth'
import { getServerUser } from '@/lib/auth/server-user'
import { getAccountBusinessContext } from '@/lib/actions/account-context'
import { resolveBDashboardLayoutContext } from '@/lib/secretariado/b-dashboard-context'
import { getActiveSession, getOpenBookingRequestNotifications } from '@/lib/actions/booking-request'
import { getPendingBusinessConnectionsForUser } from '@/lib/actions/professionals'
import { getLocationsNavSummary } from '@/lib/actions/locations'
import { getProfessionalsNavSummary } from '@/lib/actions/professionals'
import { getProntuarioSchemasNavSummary } from '@/lib/actions/prontuario'
import { getBSetupWizardContext } from '@/lib/actions/b-setup-wizard'
import { resolveInitialSetupState } from '@/lib/initial-setup/steps'
import { DashboardTopbar } from '@/components/DashboardTopbar'
import { BusinessDashboardSidebarPanel } from './BusinessDashboardSidebarPanel'
import { BusinessSidebarAutoCompactController } from './BusinessSidebarAutoCompactController'
import { MobileNavProvider } from '@/components/dashboard/MobileNavContext'
import { MobileSidebarDrawer } from '@/components/dashboard/MobileSidebarDrawer'
import { BDashboardBottomNav } from './BDashboardBottomNav'
import { MobileCapacitorShell } from '@/components/mobile/MobileCapacitorShell'
import { DashboardLiveRefresh } from '@/components/dashboard/DashboardLiveRefresh'
import { BSetupWizardProviderShell, BSetupWizardMainExtras } from '@/components/dashboard/b-setup-wizard/BSetupWizardShell'
import { PlanExpirationBannerGate } from '@/components/plans/PlanExpirationBannerGate'
import { getCachedBusinessPlanSnapshot } from '@/lib/plans/cached-dashboard-plan'
import { PlanCapabilitiesProvider } from '@/components/plans/PlanCapabilitiesContext'
import {
  isBusinessDashboardRestricted,
  parseBusinessAccountStatus,
} from '@/lib/business/account-status'
import {
  parseAccountSuspensionReason,
} from '@/lib/business/account-suspension-reasons'
import { getBusinessVerificationDocumentsForOwner } from '@/lib/actions/business-verification'
import { BusinessVerificationWall } from '@/components/business/BusinessVerificationWall'
import { WhatsAppDisconnectLoginPrompt } from '@/components/dashboard/WhatsAppDisconnectLoginPrompt'
import { SESSION_STARTED_COOKIE } from '@/lib/auth/session-lifetime'
import type { LegalPersonType } from '@/lib/validation/br-tax-id'
import { isSimplifiedPublicPageEnabled } from '@/lib/platform/platform-settings'
import type { PublicPageTemplate } from '@/lib/actions/business'
import { BDashboardPermissionsProvider } from './BDashboardPermissionsContext'
import { BSecretariadoGuard } from './BSecretariadoGuard'
import { defaultSecretariadoLandingPath } from '@/lib/secretariado/permissions'
import { getRequestPathname } from '@/lib/navigation/request-pathname'
import { redirectIfSecretariadoPathDenied } from '@/lib/dashboard/secretariado-path-guard'
import { hasUnreadChangelog } from '@/lib/actions/product-changelog'

export default async function BDashboardLayout({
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

  const sessionStartedAt = (await cookies()).get(SESSION_STARTED_COOKIE)?.value ?? null

  const bCtx = await resolveBDashboardLayoutContext()
  if (!bCtx) {
    redirect('/p/dashboard')
  }

  const { mode, businessId, businessName, businessSlug, linkedProf, permissions } = bCtx
  const isSecretariadoMode = mode === 'secretariado'

  if (isSecretariadoMode && permissions) {
    const pathname = await getRequestPathname()
    redirectIfSecretariadoPathDenied(pathname, permissions)
  }

  const [accountCtx, activeSession, connectionRequests, bookingNotifications, locationsNav, professionalsNav, recordsNav, setupWizard, unreadChangelog] =
    await Promise.all([
      getAccountBusinessContext(),
      getActiveSession(),
      getPendingBusinessConnectionsForUser(),
      getOpenBookingRequestNotifications(),
      getLocationsNavSummary(),
      getProfessionalsNavSummary(),
      getProntuarioSchemasNavSummary(),
      isSecretariadoMode ? Promise.resolve(null) : getBSetupWizardContext(),
      hasUnreadChangelog(user.id),
    ])

  const accountStatus = parseBusinessAccountStatus(bCtx.accountStatus)
  const dashboardRestricted = isBusinessDashboardRestricted(accountStatus)

  if (dashboardRestricted && isSecretariadoMode) {
    redirect(defaultSecretariadoLandingPath(permissions!, { skipBPanel: true }))
  }

  if (dashboardRestricted) {
    const priorDocuments = await getBusinessVerificationDocumentsForOwner()
    const legalRaw = bCtx.legalPersonType
    const personKind: LegalPersonType =
      legalRaw === 'pf' || legalRaw === 'pj'
        ? legalRaw
        : String(bCtx.cnpj ?? '').replace(/\D/g, '').length === 11
          ? 'pf'
          : 'pj'

    return (
      <>
        <WhatsAppDisconnectLoginPrompt
          userId={user.id}
          businessId={businessId}
          sessionStartedAt={sessionStartedAt}
          enabled={!isSecretariadoMode}
        />
        <div className="flex h-[100dvh] flex-col overflow-hidden bg-surface">
          <DashboardTopbar
            userName={user.user_metadata?.full_name ?? user.email ?? 'Usuário'}
            userEmail={user.email ?? ''}
            businessName={businessName}
            businessSlug={businessSlug}
            businesses={accountCtx.allBusinesses}
            currentBusinessId={businessId}
            activeSession={activeSession}
            showAdminPanel={showAdminPanel}
            connectionRequests={connectionRequests}
            bookingNotifications={bookingNotifications}
            showNotificationStatus={false}
            notificationStatusVariant="owner"
          />
          <main className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden touch-pan-y px-4 pt-4 pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] sm:px-6 sm:pt-6 sm:pb-[max(1.5rem,env(safe-area-inset-bottom,0px))] md:px-8 md:pt-8 md:pb-[max(2rem,env(safe-area-inset-bottom,0px))] [-webkit-overflow-scrolling:touch]">
            <BusinessVerificationWall
              businessName={businessName}
              personKind={personKind}
              accountStatus={accountStatus}
              verificationNote={bCtx.verificationNote}
              suspensionReason={
                accountStatus === 'suspended'
                  ? parseAccountSuspensionReason(bCtx.accountSuspensionReason)
                  : null
              }
              verificationSubmittedAt={bCtx.verificationSubmittedAt}
              priorDocuments={priorDocuments}
            />
          </main>
        </div>
      </>
    )
  }

  const [businessPlan, simplifiedPublicPageEnabled] = await Promise.all([
    getCachedBusinessPlanSnapshot(businessId),
    isSimplifiedPublicPageEnabled(),
  ])

  const publicPageTemplate: PublicPageTemplate = bCtx.publicPageTemplate

  const setupPendingCount = setupWizard
    ? (() => {
        const s = resolveInitialSetupState(setupWizard.counts)
        return s.totalSteps - s.completedCount
      })()
    : 0

  const sidebarPlan = { name: businessPlan.name, slug: businessPlan.slug }

  const permissionsValue = {
    isSecretariado: isSecretariadoMode,
    permissions: isSecretariadoMode ? permissions : null,
  }

  const layoutBody = (
    <BDashboardPermissionsProvider value={permissionsValue}>
    <BSecretariadoGuard />
    <PlanCapabilitiesProvider plan={businessPlan}>
    <MobileNavProvider>
    <BusinessSidebarAutoCompactController />
    <div
      id="dashboard-layout-shell"
      data-auto-compact="false"
      className="h-[100dvh] overflow-hidden flex bg-surface dark:bg-surface"
    >
      {/* ── SIDEBAR ── */}
      <aside
        id="dashboard-desktop-sidebar"
        data-compact="false"
        className="dashboard-sidebar group/sidebar-shell hidden md:flex w-64 data-[compact=true]:w-20 shrink-0 h-[100dvh] overflow-hidden flex-col bg-white dark:bg-surface-container-low border-r border-outline-variant/20 transition-[width] duration-200 relative"
      >
        <div className="w-1 shrink-0 self-stretch bg-tertiary/60 dark:bg-tertiary/40 rounded-full absolute left-0 top-4 bottom-4" />
        <BusinessDashboardSidebarPanel
          businessSlug={businessSlug}
          publicPageTemplate={publicPageTemplate}
          simplifiedPublicPageEnabled={simplifiedPublicPageEnabled}
          showCompactToggle
          locationsNav={locationsNav}
          professionalsNav={professionalsNav}
          recordsNav={recordsNav}
          setupPendingCount={setupPendingCount}
          planName={sidebarPlan?.name}
          planSlug={sidebarPlan?.slug}
          planFeatures={businessPlan.features}
          secretariadoPermissions={permissionsValue.permissions}
          isSecretariadoMode={isSecretariadoMode}
          unreadChangelog={unreadChangelog}
        />
      </aside>

      <MobileSidebarDrawer
        title="Painel de Configurações"
        panelClassName="bg-white dark:bg-surface-container-low"
      >
        <BusinessDashboardSidebarPanel
          businessSlug={businessSlug}
          publicPageTemplate={publicPageTemplate}
          simplifiedPublicPageEnabled={simplifiedPublicPageEnabled}
          showCompactToggle={false}
          embeddedInDrawer
          locationsNav={locationsNav}
          professionalsNav={professionalsNav}
          recordsNav={recordsNav}
          setupPendingCount={setupPendingCount}
          planName={sidebarPlan?.name}
          planSlug={sidebarPlan?.slug}
          planFeatures={businessPlan.features}
          secretariadoPermissions={permissionsValue.permissions}
          isSecretariadoMode={isSecretariadoMode}
          unreadChangelog={unreadChangelog}
        />
      </MobileSidebarDrawer>

      {/* ── MAIN ── */}
      <div className="flex-1 min-w-0 h-[100dvh] overflow-hidden flex flex-col">
        <DashboardTopbar
          userName={user.user_metadata?.full_name ?? user.email ?? 'Usuário'}
          userEmail={user.email ?? ''}
          businessName={businessName}
          businessSlug={businessSlug}
          businesses={accountCtx.allBusinesses}
          currentBusinessId={businessId}
          activeSession={activeSession}
          showAdminPanel={showAdminPanel}
          connectionRequests={connectionRequests}
          bookingNotifications={bookingNotifications}
          showNotificationStatus={!isSecretariadoMode}
          notificationStatusVariant={isSecretariadoMode ? 'professional' : 'owner'}
        />
        <div
          id="dashboard-main-scroll"
          className="relative flex-1 min-h-0 overflow-y-auto overflow-x-hidden touch-pan-y bg-surface dark:bg-surface [-webkit-overflow-scrolling:touch]"
        >
          <main
            className={[
              'px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom,0px))]',
              'sm:px-6 sm:pt-6 sm:pb-[max(1.5rem,env(safe-area-inset-bottom,0px))]',
              'md:px-8 md:pt-8 md:pb-[max(2rem,env(safe-area-inset-bottom,0px))]',
            ].join(' ')}
          >
            {setupWizard ? <BSetupWizardMainExtras /> : null}
            {!isSecretariadoMode ? <PlanExpirationBannerGate /> : null}
            {children}
          </main>
          <div
            id="dashboard-bottom-nav-spacer"
            className="shrink-0 md:hidden h-[calc(4.25rem+env(safe-area-inset-bottom,0px))]"
            aria-hidden
          />
        </div>
        <BDashboardBottomNav />
      </div>
    </div>
    <DashboardLiveRefresh />
    <MobileCapacitorShell />
    </MobileNavProvider>
    </PlanCapabilitiesProvider>
    </BDashboardPermissionsProvider>
  )

  return setupWizard ? (
    <BSetupWizardProviderShell initial={setupWizard}>
      <WhatsAppDisconnectLoginPrompt
        userId={user.id}
        businessId={businessId}
        sessionStartedAt={sessionStartedAt}
        enabled={!isSecretariadoMode}
      />
      {layoutBody}
    </BSetupWizardProviderShell>
  ) : (
    <>
      <WhatsAppDisconnectLoginPrompt
        userId={user.id}
        businessId={businessId}
        sessionStartedAt={sessionStartedAt}
        enabled={!isSecretariadoMode}
      />
      {layoutBody}
    </>
  )
}
