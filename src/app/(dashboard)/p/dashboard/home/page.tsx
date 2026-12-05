import {
  getActiveSession,
  getCheckInPageBookings,
  getPendingBookingRequestsCount,
  getTodayBookings,
  getUpcomingScheduledCounts,
} from '@/lib/actions/booking-request'
import { getPublicProfessionalServiceLinks } from '@/lib/actions/professionals'
import { attachServiceLocationIds } from '@/lib/actions/services'
import { createClient } from '@/lib/db-client/server'
import { getPDashboardOperationalScope } from '@/lib/dashboard/p-dashboard-operational-scope'
import {
  redirectIfNoPDashboardScope,
  redirectIfSecretariadoModuleDenied,
} from '@/lib/dashboard/p-dashboard-route-guards'
import { HomeDashboard } from './HomeDashboard'

export const metadata = { title: 'Início — KLIEEN' }

export default async function HomePage() {
  const operational = await getPDashboardOperationalScope()
  redirectIfNoPDashboardScope(operational?.scope ?? null)
  redirectIfSecretariadoModuleDenied(operational!.scope, 'p_home')

  const { scope, dataScope, effectiveProfessionalId, professionals } = operational!
  const { businessId, linkedProf, ownedBusiness } = scope
  const supabase = await createClient()

  const [
    todayBookings,
    checkInBookings,
    upcomingScheduled,
    pendingRequestsCount,
    activeSession,
    { data: rawServices },
    { data: locations },
  ] = await Promise.all([
    getTodayBookings(dataScope),
    getCheckInPageBookings(dataScope),
    getUpcomingScheduledCounts({ professionalId: effectiveProfessionalId ?? undefined }),
    getPendingBookingRequestsCount(dataScope),
    getActiveSession(),
    supabase
      .from('business_services')
      .select('id, name, duration_min, price_cents, location_id')
      .eq('business_id', businessId)
      .eq('is_active', true)
      .order('sort_order', { ascending: true })
      .order('name', { ascending: true }),
    supabase
      .from('business_locations')
      .select('id, name, is_main')
      .eq('business_id', businessId)
      .eq('is_active', true)
      .order('is_main', { ascending: false })
      .order('created_at', { ascending: true }),
  ])

  const professionalIds = professionals.map((p) => p.id)
  const [services, professionalServiceLinks] = await Promise.all([
    attachServiceLocationIds(supabase, rawServices ?? []),
    getPublicProfessionalServiceLinks(professionalIds),
  ])

  const walkInFormOptions = {
    businessId,
    services,
    professionals: professionals.map((p) => ({ id: p.id, name: p.name })),
    locations: (locations ?? []).map((loc) => ({
      id: loc.id,
      name: loc.name,
      is_main: loc.is_main,
    })),
    preferredProfessionalId: effectiveProfessionalId,
    professionalServiceLinks,
  }

  return (
    <HomeDashboard
      business={{ name: ownedBusiness?.name ?? linkedProf!.businessName }}
      todayBookings={todayBookings}
      checkInBookings={checkInBookings}
      upcomingScheduled={upcomingScheduled}
      professionals={professionals}
      pendingRequestsCount={pendingRequestsCount}
      walkInFormOptions={walkInFormOptions}
      activeSession={activeSession}
    />
  )
}
