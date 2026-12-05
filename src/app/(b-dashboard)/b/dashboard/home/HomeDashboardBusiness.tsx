'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'
import type { BusinessDashboardOverview } from '@/lib/actions/business-overview'
import { BusinessHomeHero } from './BusinessHomeHero'
import { BusinessHomeMonthStats } from './BusinessHomeMonthStats'
import { InitialSetupHomeBanner } from '@/components/dashboard/initial-setup/InitialSetupChecklist'
import { InitialSetupCompleteBannerGate } from '@/components/dashboard/initial-setup/InitialSetupCompleteBannerGate'
import { BusinessHomeTodayHero } from './BusinessHomeTodayHero'
import { BusinessHomeSchedule } from './BusinessHomeSchedule'
import { BusinessHomeActionsPanel } from './BusinessHomeActionsPanel'
import { BusinessHomeProfessionalsList } from './BusinessHomeProfessionalsList'
import { BusinessHomeRecentActivity } from './BusinessHomeRecentActivity'
import { BusinessHomeBillingSection } from './BusinessHomeBillingSection'

export function HomeDashboardBusiness({
  overview,
}: {
  overview: BusinessDashboardOverview
}) {
  const router = useRouter()

  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        router.refresh()
      }
    }, 180_000)
    return () => window.clearInterval(id)
  }, [router])

  const showProfessionalLine = overview.professionals.length > 1
  const today = overview.today
  const todayCount =
    overview.today.scheduled + overview.today.done + overview.today.inSession

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-7xl flex-col gap-6 sm:gap-8">
      <BusinessHomeHero
        businessName={overview.business.name}
        todayCount={todayCount}
        pendingRequests={overview.pendingRequestsCount}
        overdueRecallCount={overview.overdueRecallCount}
      />

      <InitialSetupCompleteBannerGate />

      <InitialSetupHomeBanner />

      <BusinessHomeTodayHero
        scheduled={today.scheduled}
        inSession={today.inSession}
        done={today.done}
        pending={today.pending}
      />

      {/* Area 2: Month KPIs */}
      <BusinessHomeMonthStats
        appointments={overview.month.appointments}
        uniquePatients={overview.month.uniquePatients}
        conversionPct={overview.month.conversionPct}
        done={overview.month.done}
        totalRequests={overview.month.totalRequests}
      />

      <BusinessHomeBillingSection summary={overview.billingMonth} />

      {/* Area 3: Today panel (schedule 8 + actions 4) */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-8">
          <BusinessHomeSchedule
            todayBookings={overview.todayBookings}
            showProfessionalLine={showProfessionalLine}
          />
        </div>
        <div className="lg:col-span-4">
          <BusinessHomeActionsPanel
            pendingRequestsCount={overview.pendingRequestsCount}
          />
        </div>
      </section>

      {/* Area 4: Month recap */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="lg:col-span-6">
          <BusinessHomeProfessionalsList
            professionals={overview.professionalsByVolume}
          />
        </div>
        <div className="lg:col-span-6">
          <BusinessHomeRecentActivity items={overview.recentActivity} />
        </div>
      </section>
    </div>
  )
}
