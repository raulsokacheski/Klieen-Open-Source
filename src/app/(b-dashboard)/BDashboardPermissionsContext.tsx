'use client'

import { createContext, useContext } from 'react'
import type { SecretariadoPermissions } from '@/lib/secretariado/permissions'

export type BDashboardPermissionsValue = {
  isSecretariado: boolean
  permissions: SecretariadoPermissions | null
}

const defaultValue: BDashboardPermissionsValue = {
  isSecretariado: false,
  permissions: null,
}

const BDashboardPermissionsContext = createContext<BDashboardPermissionsValue>(defaultValue)

export function BDashboardPermissionsProvider({
  value,
  children,
}: {
  value: BDashboardPermissionsValue
  children: React.ReactNode
}) {
  return (
    <BDashboardPermissionsContext.Provider value={value}>
      {children}
    </BDashboardPermissionsContext.Provider>
  )
}

export function useBDashboardPermissions() {
  return useContext(BDashboardPermissionsContext)
}
