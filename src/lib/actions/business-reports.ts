'use server'

import { getBDashboardOwnerBusiness } from '@/lib/secretariado/b-dashboard-page'
import { getCachedReportsBookingData } from '@/lib/dashboard/cached-reports-data'
import { fetchProfessionalsForOverview } from '@/lib/dashboard/business-overview-queries'
import {
  computeProfessionalsByVolume,
  isInCurrentMonth,
} from '@/lib/dashboard/reports-stats'
import type { ReportsStats } from '@/lib/dashboard/reports-stats'
import type { BusinessProfessionalVolume } from '@/lib/actions/business-overview'
import {
  computeConvenioUsageByProfessional,
  type ConvenioUsageByProfessional,
  type ConvenioUsageStats,
} from '@/lib/dashboard/convenio-usage-stats'
import {
  getBillingMonthBreakdownsWithAdminClient,
  getBillingMonthSummaryWithAdminClient,
  type BillingMonthBreakdowns,
  type BillingMonthSummary,
} from '@/lib/actions/billing-analytics'
import { currentMonthYm } from '@/lib/dashboard/billing-display'
export type BusinessReportsData = {
  business: { id: string; name: string; slug: string }
  stats: ReportsStats
  professionalsByVolume: BusinessProfessionalVolume[]
  convenioUsage: ConvenioUsageStats
  convenioByProfessional: ConvenioUsageByProfessional[]
  billingMonth: BillingMonthSummary
  billingBreakdowns: BillingMonthBreakdowns
}

export async function getBusinessReportsData(): Promise<BusinessReportsData | null> {
  const business = await getBDashboardOwnerBusiness()
  if (!business) return null

  const businessId = business.id

  const monthYm = currentMonthYm()

  const [reportsData, professionals, billingMonth, billingBreakdowns] = await Promise.all([
    getCachedReportsBookingData({ businessId }),
    fetchProfessionalsForOverview(businessId),
    getBillingMonthSummaryWithAdminClient({ businessId, monthYm }),
    getBillingMonthBreakdownsWithAdminClient({ businessId, monthYm }),
  ])

  const { requests, stats, convenioUsage } = reportsData

  const monthRequests = requests.filter((r) => isInCurrentMonth(r.preferred_date))
  const professionalsByVolume = computeProfessionalsByVolume(monthRequests, professionals, 20)
  const convenioByProfessional = computeConvenioUsageByProfessional(requests, professionals)

  return {
    business: { id: businessId, name: business.name, slug: business.slug },
    stats,
    professionalsByVolume,
    convenioUsage,
    convenioByProfessional,
    billingMonth,
    billingBreakdowns,
  }
}
