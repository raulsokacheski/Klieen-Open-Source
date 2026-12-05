import 'server-only'

import type { TodayBooking, BookingRequest } from '@/lib/actions/booking-request'
import type { ProfessionalSummary } from '@/lib/actions/professionals'
import type { BillingMonthSummary } from '@/lib/actions/billing-analytics'
import {
  fetchBillingMonthSummaryForOverview,
  fetchOverdueRecallCountForOverview,
  fetchProfessionalsForOverview,
  fetchSetupCountsForOverview,
  fetchTodayBookingsForOverview,
} from '@/lib/dashboard/business-overview-queries'
import { countPendingBookingRequestsForNav } from '@/lib/dashboard/nav-counts-queries'
import { fetchBookingRequestsInDateRangeForCache } from '@/lib/dashboard/reports-booking-queries'
import {
  isInCurrentMonth,
  computeProfessionalsByVolume,
} from '@/lib/dashboard/reports-stats'
import { buildPatientUniqueKey } from '@/lib/patients/patient-identity'
import { currentMonthYm } from '@/lib/dashboard/billing-display'
import { getTodayDateSaoPaulo } from '@/lib/date/brazil-today'

export type BusinessActivityType = 'success' | 'warning' | 'info'

export type BusinessRecentActivity = {
  id: string
  label: string
  relativeTime: string
  type: BusinessActivityType
}

export type BusinessProfessionalVolume = {
  id: string
  name: string
  specialty: string | null
  avatar_url: string | null
  monthAppointments: number
}

export type BusinessDashboardOverview = {
  business: { name: string; slug: string }
  todayBookings: TodayBooking[]
  today: {
    scheduled: number
    inSession: number
    done: number
    pending: number
  }
  month: {
    appointments: number
    uniquePatients: number
    conversionPct: number
    done: number
    totalRequests: number
  }
  pendingRequestsCount: number
  overdueRecallCount: number
  setup: {
    locationsCount: number
    servicesCount: number
    professionalsCount: number
  }
  professionalsByVolume: BusinessProfessionalVolume[]
  recentActivity: BusinessRecentActivity[]
  professionals: ProfessionalSummary[]
  /** Agregados de cobrança do mês corrente (data de encerramento quando houver). */
  billingMonth: BillingMonthSummary
}

function firstDayOfMonthIso(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  return `${y}-${m}-01`
}

function todayIso(): string {
  return getTodayDateSaoPaulo()
}

function computeTodayStats(bookings: TodayBooking[]) {
  return {
    scheduled: bookings.filter((b) => b.status === 'scheduled').length,
    inSession: bookings.filter(
      (b) => b.session_started_at !== null && b.session_ended_at === null,
    ).length,
    done: bookings.filter((b) => b.status === 'done').length,
    pending: bookings.filter((b) => b.status === 'pending' || b.status === 'contacted').length,
  }
}

function computeMonthStats(requests: BookingRequest[]) {
  const monthRequests = requests.filter((r) => isInCurrentMonth(r.preferred_date))
  const scheduledCount = monthRequests.filter((r) => r.status === 'scheduled').length
  const doneCount = monthRequests.filter((r) => r.status === 'done').length
  const appointments = scheduledCount + doneCount
  const uniquePatients = new Set(
    monthRequests.map((r) => buildPatientUniqueKey(r.patient_phone, r.patient_name)),
  ).size
  const totalRequests = monthRequests.length
  const conversionPct =
    totalRequests > 0 ? Math.round(((scheduledCount + doneCount) / totalRequests) * 100) : 0

  return {
    appointments,
    uniquePatients,
    conversionPct,
    done: doneCount,
    totalRequests,
  }
}

const rtf = new Intl.RelativeTimeFormat('pt-BR', { numeric: 'auto' })

function formatRelativeTime(iso: string): string {
  const then = new Date(iso).getTime()
  if (!Number.isFinite(then)) return 'recentemente'

  const now = Date.now()
  const diffSec = Math.round((then - now) / 1000)

  const units: { unit: Intl.RelativeTimeFormatUnit; seconds: number }[] = [
    { unit: 'year', seconds: 60 * 60 * 24 * 365 },
    { unit: 'month', seconds: 60 * 60 * 24 * 30 },
    { unit: 'week', seconds: 60 * 60 * 24 * 7 },
    { unit: 'day', seconds: 60 * 60 * 24 },
    { unit: 'hour', seconds: 60 * 60 },
    { unit: 'minute', seconds: 60 },
  ]

  for (const { unit, seconds } of units) {
    if (Math.abs(diffSec) >= seconds || unit === 'minute') {
      const value = Math.round(diffSec / seconds)
      if (!Number.isFinite(value)) return 'recentemente'
      try {
        return rtf.format(value, unit)
      } catch {
        return 'recentemente'
      }
    }
  }

  return rtf.format(0, 'second')
}

function activityFromRequest(r: Pick<BookingRequest, 'status' | 'patient_name' | 'professional_name'>): {
  label: string
  type: BusinessActivityType
} {
  const patient = r.patient_name.trim() || 'Paciente'
  const profSuffix = r.professional_name ? ` — ${r.professional_name}` : ''

  switch (r.status) {
    case 'scheduled':
      return { label: `Agendamento confirmado — ${patient}${profSuffix}`, type: 'success' }
    case 'done':
      return { label: `Consulta concluída — ${patient}${profSuffix}`, type: 'success' }
    case 'cancelled':
      return { label: `Solicitação cancelada — ${patient}`, type: 'warning' }
    case 'late':
      return { label: `Não compareceu — ${patient}`, type: 'warning' }
    case 'contacted':
      return { label: `Solicitação em contato — ${patient}`, type: 'info' }
    default:
      return { label: `Nova solicitação — ${patient}`, type: 'info' }
  }
}

function recentActivityFromRequests(requests: BookingRequest[]): BusinessRecentActivity[] {
  return [...requests]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 8)
    .map((row) => {
      const { label, type } = activityFromRequest(row)
      return {
        id: row.id,
        label,
        relativeTime: formatRelativeTime(row.created_at),
        type,
      }
    })
}

export async function loadBusinessDashboardOverview(business: {
  id: string
  name: string
  slug: string
}): Promise<BusinessDashboardOverview> {
  const businessId = business.id
  const dateFrom = firstDayOfMonthIso()
  const dateTo = todayIso()

  const [
    todayBookings,
    pendingRequestsCount,
    overdueRecallCount,
    professionals,
    monthRequests,
    setupCounts,
    billingMonth,
  ] = await Promise.all([
    fetchTodayBookingsForOverview(businessId),
    countPendingBookingRequestsForNav({ businessId }),
    fetchOverdueRecallCountForOverview(businessId),
    fetchProfessionalsForOverview(businessId),
    fetchBookingRequestsInDateRangeForCache({
      businessId,
      dateFrom,
      dateTo,
      statuses: ['pending', 'contacted', 'scheduled', 'done', 'late', 'cancelled'],
    }),
    fetchSetupCountsForOverview(businessId),
    fetchBillingMonthSummaryForOverview(businessId, currentMonthYm()),
  ])

  const monthRequestsInMonth = monthRequests.filter((r) => isInCurrentMonth(r.preferred_date))
  let recentActivity: BusinessRecentActivity[] = []
  try {
    recentActivity = recentActivityFromRequests(monthRequests)
  } catch (err) {
    console.error('[loadBusinessDashboardOverview] recentActivity', err)
  }

  return {
    business: { name: business.name, slug: business.slug },
    todayBookings,
    today: computeTodayStats(todayBookings),
    month: computeMonthStats(monthRequests),
    pendingRequestsCount,
    overdueRecallCount,
    setup: {
      locationsCount: setupCounts.locationsCount,
      servicesCount: setupCounts.servicesCount,
      professionalsCount: professionals.length,
    },
    professionalsByVolume: computeProfessionalsByVolume(monthRequestsInMonth, professionals),
    recentActivity,
    professionals,
    billingMonth,
  }
}
