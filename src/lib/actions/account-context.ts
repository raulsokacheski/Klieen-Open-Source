'use server'

import { cache } from 'react'
import { cookies } from 'next/headers'
import { buildAccountBusinessOptions } from '@/lib/account/account-business-options'
import { getUserBusiness, getUserBusinesses } from './business'
import {
  getLinkedProfessionalContext,
  getLinkedProfessionalBusinessSummaries,
  getConnectedUnassignedBusiness,
  type LinkedProfessionalContext,
  type LinkedBusinessSummary,
} from './professionals'

type OwnedBusinessRow = Awaited<ReturnType<typeof getUserBusinesses>>[number]

type ConnectedUnassigned = Awaited<ReturnType<typeof getConnectedUnassignedBusiness>>

export type AccountBusinessContext = {
  ownedBusiness: Awaited<ReturnType<typeof getUserBusiness>>
  ownedBusinesses: OwnedBusinessRow[]
  linkedProf: LinkedProfessionalContext | null
  linkedBusinesses: LinkedBusinessSummary[]
  connectedUnassigned: ConnectedUnassigned
  allBusinesses: ReturnType<typeof buildAccountBusinessOptions>
  currentBusinessId: string | null
  /** Cookie aponta para negócio vinculado (não é dono). */
  actingAsLinked: boolean
  /** Painel /p/dashboard no modo profissional vinculado (não dono). */
  isLinkedProfessional: boolean
}

const loadAccountBusinessContext = cache(async (): Promise<AccountBusinessContext> => {
  const [ownedBusiness, ownedBusinesses, linkedProf, linkedBusinesses, connectedUnassigned] =
    await Promise.all([
      getUserBusiness(),
      getUserBusinesses(),
      getLinkedProfessionalContext(),
      getLinkedProfessionalBusinessSummaries(),
      getConnectedUnassignedBusiness(),
    ])

  const cookieStore = await cookies()
  const activeId = cookieStore.get('active_business_id')?.value ?? null
  const ownsActive =
    activeId != null && ownedBusinesses.some((b) => b.id === activeId)

  const actingAsLinked =
    linkedProf != null &&
    activeId === linkedProf.businessId &&
    !ownsActive &&
    linkedBusinesses.some((b) => b.id === linkedProf.businessId)

  const allBusinesses = buildAccountBusinessOptions({
    ownedBusinesses,
    linkedBusinesses,
    connectedUnassigned,
  })

  const currentBusinessId = actingAsLinked
    ? linkedProf!.businessId
    : ownedBusiness?.id ??
      linkedProf?.businessId ??
      linkedBusinesses[0]?.id ??
      ownedBusinesses[0]?.id ??
      null

  return {
    ownedBusiness,
    ownedBusinesses,
    linkedProf,
    linkedBusinesses,
    connectedUnassigned,
    allBusinesses,
    currentBusinessId,
    actingAsLinked,
    isLinkedProfessional:
      actingAsLinked || (!ownedBusiness && linkedBusinesses.length > 0),
  }
})

export async function getAccountBusinessContext(): Promise<AccountBusinessContext> {
  return loadAccountBusinessContext()
}
