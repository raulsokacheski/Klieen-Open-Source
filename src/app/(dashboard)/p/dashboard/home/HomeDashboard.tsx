'use client'

import { useEffect, useMemo } from 'react'
import { useRouter } from 'next/navigation'
import { useProfessionalFilter } from '@/app/(dashboard)/ProfessionalFilterContext'
import type { ActiveSession, TodayBooking, UpcomingScheduledCounts } from '@/lib/actions/booking-request'
import type { ProfessionalSummary } from '@/lib/actions/professionals'
import {
  WalkInSessionLauncher,
  type WalkInFormOptions,
} from '@/components/walk-in/WalkInSessionLauncher'
import { HomeHero } from './HomeHero'
import { HomeStatCards } from './HomeStatCards'
import { HomeScheduleSection } from './HomeScheduleSection'
import { HomeQuickActions } from './HomeQuickActions'
import { HomeWaitingAlert } from './HomeWaitingAlert'
import { HomePreReadyAlert } from './HomePreReadyAlert'
import { computeTodayStatCounts, resolveUpcomingScheduledCount } from './home-stat-filter'
import { isBookingPreAttendanceReady, isBookingWaiting } from '@/lib/booking/booking-waiting-state'
import { useLinkedDelegationNav } from '@/app/(dashboard)/LinkedDelegationNavContext'

type Business = { name: string }

interface Props {
  business: Business
  todayBookings: TodayBooking[]
  checkInBookings: TodayBooking[]
  upcomingScheduled: UpcomingScheduledCounts
  professionals: ProfessionalSummary[]
  pendingRequestsCount: number
  walkInFormOptions: WalkInFormOptions
  activeSession: ActiveSession | null
}

export function HomeDashboard({
  business,
  todayBookings,
  checkInBookings,
  upcomingScheduled,
  professionals,
  pendingRequestsCount,
  walkInFormOptions,
  activeSession,
}: Props) {
  const router = useRouter()
  const { selectedProfId, lockedProfId, mounted } = useProfessionalFilter()
  const { isTempProfessional } = useLinkedDelegationNav()

  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        router.refresh()
      }
    }, 60_000)
    return () => window.clearInterval(id)
  }, [router])

  const filterProfId = selectedProfId ?? lockedProfId ?? null
  const selectedProf = professionals.find((p) => p.id === filterProfId) ?? null

  const todayAgenda = useMemo(() => {
    const checkInById = new Map(checkInBookings.map((b) => [b.id, b]))
    let list = todayBookings.map((b) => {
      const patch = checkInById.get(b.id)
      return patch ? { ...b, ...patch } : b
    })
    if (filterProfId) list = list.filter((b) => b.professional_id === filterProfId)
    return list
  }, [todayBookings, checkInBookings, filterProfId])

  const checkInAgenda = useMemo(() => {
    if (!filterProfId) return checkInBookings
    return checkInBookings.filter((b) => b.professional_id === filterProfId)
  }, [checkInBookings, filterProfId])

  const waitingBookings = useMemo(
    () => checkInAgenda.filter(isBookingWaiting),
    [checkInAgenda],
  )

  const preReadyBookings = useMemo(
    () => todayAgenda.filter(isBookingPreAttendanceReady),
    [todayAgenda],
  )

  const { inSessionCount, doneCount } = useMemo(
    () => computeTodayStatCounts(todayAgenda),
    [todayAgenda],
  )

  const waitingCount = waitingBookings.length

  const upcomingScheduledCount = resolveUpcomingScheduledCount(upcomingScheduled, filterProfId)

  const showProfessionalLine = !filterProfId && professionals.length > 1

  const walkInOptionsForFilter: WalkInFormOptions = {
    ...walkInFormOptions,
    preferredProfessionalId: filterProfId ?? walkInFormOptions.preferredProfessionalId ?? null,
  }

  if (!mounted) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    )
  }

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-8">
      <HomeHero
        business={business}
        selectedProf={selectedProf}
        onRefresh={() => router.refresh()}
      />

      <HomeWaitingAlert bookings={waitingBookings} />
      <HomePreReadyAlert bookings={preReadyBookings} />

      <HomeStatCards
        upcomingScheduledCount={upcomingScheduledCount}
        waitingCount={waitingCount}
        inSessionCount={inSessionCount}
        doneTodayCount={doneCount}
        requestsCount={pendingRequestsCount}
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
        <div className="order-1 xl:col-span-2">
          <HomeScheduleSection
            profBookings={todayAgenda}
            showProfessionalLine={showProfessionalLine}
          />
        </div>

        <div className="order-2 flex flex-col gap-4">
          {!isTempProfessional ? (
          <div className="rounded-2xl border border-primary/25 bg-primary/5 p-4">
            <p className="mb-2 text-xs font-semibold text-on-surface-variant">
              Paciente na loja agora?
            </p>
            <WalkInSessionLauncher
              formOptions={walkInOptionsForFilter}
              activeSession={activeSession}
              variant="button"
            />
          </div>
          ) : null}
          <HomeQuickActions
            pendingRequestsCount={pendingRequestsCount}
            waitingCheckInCount={waitingCount}
          />
        </div>
      </div>
    </div>
  )
}
