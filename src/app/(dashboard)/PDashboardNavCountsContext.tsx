'use client'

import { createContext, useContext } from 'react'

export type PDashboardNavCounts = {
  waitingCheckInCount: number
  pendingRequestsCount: number
}

const defaultCounts: PDashboardNavCounts = {
  waitingCheckInCount: 0,
  pendingRequestsCount: 0,
}

const PDashboardNavCountsContext = createContext<PDashboardNavCounts>(defaultCounts)

export function PDashboardNavCountsProvider({
  value,
  children,
}: {
  value: PDashboardNavCounts
  children: React.ReactNode
}) {
  return (
    <PDashboardNavCountsContext.Provider value={value}>{children}</PDashboardNavCountsContext.Provider>
  )
}

export function usePDashboardNavCounts() {
  return useContext(PDashboardNavCountsContext)
}
