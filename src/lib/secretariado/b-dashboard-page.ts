import 'server-only'

import { cache } from 'react'

import { getCachedUserBusiness } from '@/lib/business/cached-user-business'
import { createAdminClient } from '@/lib/db-client/admin'
import { resolveBDashboardLayoutContext } from '@/lib/secretariado/b-dashboard-context'

export type BDashboardOwnerBusiness = NonNullable<Awaited<ReturnType<typeof getCachedUserBusiness>>>

/**
 * Negócio ativo em /b/dashboard (dono ou secretariado com acesso ao painel B).
 * Reutiliza o contexto do layout (React.cache) — sem query duplicada na mesma request.
 */
export const getBDashboardOwnerBusiness = cache(async (): Promise<BDashboardOwnerBusiness | null> => {
  const ctx = await resolveBDashboardLayoutContext()
  if (!ctx) return null

  if (ctx.mode === 'owner') {
    return getCachedUserBusiness()
  }

  const admin = createAdminClient()
  const { data } = await admin
    .from('businesses')
    .select('*')
    .eq('id', ctx.businessId)
    .maybeSingle()

  return data ?? null
})
