import 'server-only'

// Fetchers para unstable_cache — só createAdminClient; escopo validado fora. Ver unstable-cache.mdc

import type { SupabaseClient } from '@supabase/supabase-js'

import { createAdminClient } from '@/lib/db-client/admin'
import { applyBookingRequestsListScope } from '@/lib/dashboard/operational-booking-scope'

export type NavCountsScopeInput = {
  businessId: string
  professionalId?: string
  professionalIds?: string[]
  locationIds?: string[]
}

function isMissingCheckedInAtColumn(error: { message?: string } | null): boolean {
  return Boolean(error?.message?.toLowerCase().includes('checked_in_at'))
}

function applyNavCountsScope<Q>(
  query: Q,
  opts: Pick<NavCountsScopeInput, 'professionalId' | 'professionalIds' | 'locationIds'>,
): Q {
  return applyBookingRequestsListScope(query, opts)
}

async function countWaitingCheckInWithClient(
  supabase: SupabaseClient,
  scope: NavCountsScopeInput,
): Promise<number> {
  const query = applyNavCountsScope(
    supabase
      .from('booking_requests')
      .select('id', { count: 'exact', head: true })
      .eq('business_id', scope.businessId)
      .not('checked_in_at', 'is', null)
      .is('session_started_at', null)
      .neq('status', 'cancelled'),
    scope,
  )

  const { count, error } = await query
  if (error) {
    if (isMissingCheckedInAtColumn(error)) return 0
    return 0
  }
  return count ?? 0
}

async function countPendingBookingRequestsWithClient(
  supabase: SupabaseClient,
  scope: NavCountsScopeInput,
): Promise<number> {
  const query = applyNavCountsScope(
    supabase
      .from('booking_requests')
      .select('id', { count: 'exact', head: true })
      .eq('business_id', scope.businessId)
      .in('status', ['pending', 'contacted']),
    scope,
  )

  const { count, error } = await query
  if (error) return 0
  return count ?? 0
}

/** Contagens de navegação — admin client para uso com unstable_cache (escopo validado no layout). */
export async function countWaitingCheckInForNav(scope: NavCountsScopeInput): Promise<number> {
  return countWaitingCheckInWithClient(createAdminClient(), scope)
}

export async function countPendingBookingRequestsForNav(scope: NavCountsScopeInput): Promise<number> {
  return countPendingBookingRequestsWithClient(createAdminClient(), scope)
}
