import 'server-only'

import { cache } from 'react'
import { cookies } from 'next/headers'

import { getServerUser } from '@/lib/auth/server-user'
import { ACTIVE_BUSINESS_COOKIE } from '@/lib/billing/prepare-plan-checkout'
import { createClient } from '@/lib/db-client/server'

/** Negócio ativo do dono — deduplicado por request (React.cache; cookies OK aqui, não é unstable_cache). */
export const getCachedUserBusiness = cache(async () => {
  const user = await getServerUser()
  if (!user) return null

  const supabase = await createClient()
  const cookieStore = await cookies()
  const activeId = cookieStore.get(ACTIVE_BUSINESS_COOKIE)?.value

  if (activeId) {
    const { data: specific } = await supabase
      .from('businesses')
      .select('*')
      .eq('id', activeId)
      .eq('user_id', user.id)
      .maybeSingle()
    if (specific) return specific
  }

  const { data } = await supabase
    .from('businesses')
    .select('*')
    .eq('user_id', user.id)
    .order('created_at', { ascending: true })
    .limit(1)
    .maybeSingle()

  return data ?? null
})
