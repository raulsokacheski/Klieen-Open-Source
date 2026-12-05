'use client'

import { createContext, useContext } from 'react'
import type { SecretariadoPermissions } from '@/lib/secretariado/permissions'

export type LinkedDelegationNavValue = {
  isLinkedProfessional: boolean
  /** True quando o vinculado é Secretariado (agenda/solicitações; valor `temp` no banco). */
  isTempProfessional: boolean
  /** Permissões efetivas do secretariado (null se não for temp). */
  secretariadoPermissions: SecretariadoPermissions | null
}

const defaultDelegation: LinkedDelegationNavValue = {
  isLinkedProfessional: false,
  isTempProfessional: false,
  secretariadoPermissions: null,
}

const LinkedDelegationNavContext = createContext<LinkedDelegationNavValue>(defaultDelegation)

export function LinkedDelegationNavProvider({
  value,
  children,
}: {
  value: LinkedDelegationNavValue
  children: React.ReactNode
}) {
  return (
    <LinkedDelegationNavContext.Provider value={value}>{children}</LinkedDelegationNavContext.Provider>
  )
}

export function useLinkedDelegationNav() {
  return useContext(LinkedDelegationNavContext)
}
