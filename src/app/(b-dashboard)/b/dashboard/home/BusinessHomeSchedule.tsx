import { HomeScheduleSection } from '@/app/(dashboard)/p/dashboard/home/HomeScheduleSection'
import type { TodayBooking } from '@/lib/actions/booking-request'

export function BusinessHomeSchedule({
  todayBookings,
  showProfessionalLine,
}: {
  todayBookings: TodayBooking[]
  showProfessionalLine: boolean
}) {
  return (
    <HomeScheduleSection
      profBookings={todayBookings}
      showProfessionalLine={showProfessionalLine}
    />
  )
}
