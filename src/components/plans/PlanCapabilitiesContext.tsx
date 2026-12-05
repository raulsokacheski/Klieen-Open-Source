'use client'

import { createContext, useContext } from 'react'
import type { DashboardPlanSnapshot } from '@/lib/plans/dashboard-plan'
import type { PlanFeatureKey } from '@/lib/plans/types'

const PlanCapabilitiesContext = createContext<DashboardPlanSnapshot | null>(null)

export function PlanCapabilitiesProvider({
  plan,
  children,
}: {
  plan: DashboardPlanSnapshot
  children: React.ReactNode
}) {
  return (
    <PlanCapabilitiesContext.Provider value={plan}>{children}</PlanCapabilitiesContext.Provider>
  )
}

export function useDashboardPlan(): DashboardPlanSnapshot | null {
  return useContext(PlanCapabilitiesContext)
}

export function usePlanFeature(feature: PlanFeatureKey): boolean {
  const plan = useDashboardPlan()
  if (!plan) return false
  return plan.features[feature] === true
}
