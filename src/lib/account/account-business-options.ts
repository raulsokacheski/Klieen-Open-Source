import type { BusinessOption } from '@/components/AccountSelector'
import { parseBusinessAccountStatus } from '@/lib/business/account-status'
import type { LinkedBusinessSummary } from '@/lib/actions/professionals'

type OwnedBusinessRow = {
  id: string
  name: string
  city: string
  state: string
  avatar_url?: string | null
  planName?: string
  planSlug?: BusinessOption['planSlug']
  account_status?: unknown
}

type ConnectedUnassigned = {
  businessId: string
  businessName: string
  businessCity: string | null
  businessState: string | null
  businessAvatarUrl: string | null
} | null

/** Lista unificada: negócios próprios + negócios em que o usuário é profissional vinculado. */
export function buildAccountBusinessOptions(input: {
  ownedBusinesses: OwnedBusinessRow[]
  linkedBusinesses: LinkedBusinessSummary[]
  connectedUnassigned: ConnectedUnassigned
}): BusinessOption[] {
  const result: BusinessOption[] = input.ownedBusinesses.map((b) => ({
    id: b.id,
    name: b.name,
    city: b.city,
    state: b.state,
    avatar_url: b.avatar_url,
    isOwned: true as const,
    planName: b.planName,
    planSlug: b.planSlug,
    accountStatus: parseBusinessAccountStatus(b.account_status),
  }))

  const seen = new Set(result.map((b) => b.id))

  const pushLinked = (row: {
    id: string
    name: string
    city: string
    state: string
    avatar_url: string | null
  }) => {
    if (seen.has(row.id)) return
    seen.add(row.id)
    result.push({
      id: row.id,
      name: row.name,
      city: row.city,
      state: row.state,
      avatar_url: row.avatar_url,
      isOwned: false as const,
    })
  }

  for (const linked of input.linkedBusinesses) {
    pushLinked(linked)
  }

  if (input.connectedUnassigned) {
    pushLinked({
      id: input.connectedUnassigned.businessId,
      name: input.connectedUnassigned.businessName,
      city: input.connectedUnassigned.businessCity ?? '',
      state: input.connectedUnassigned.businessState ?? '',
      avatar_url: input.connectedUnassigned.businessAvatarUrl,
    })
  }

  return result
}
