import type { PlanSlug } from '@/lib/plans/types'

export type BetaAccessCodeRow = {
  id: string
  code: string
  plan_slug: PlanSlug
  plan_expires_at: string | null
  code_expires_at: string | null
  admin_notes: string | null
  is_active: boolean
  created_by: string | null
  created_at: string
  updated_at: string
  redeemed_at: string | null
  redeemed_by_user_id: string | null
  redeemed_business_id: string | null
}

export type BetaAccessCodeStatus = 'available' | 'used' | 'expired' | 'inactive'

export type BetaAccessCodeListItem = BetaAccessCodeRow & {
  status: BetaAccessCodeStatus
  redeemedUserName: string | null
  redeemedUserEmail: string | null
  redeemedBusinessName: string | null
}

export type RedeemedBetaCode = {
  id: string
  code: string
  plan_slug: PlanSlug
  plan_expires_at: string | null
}
