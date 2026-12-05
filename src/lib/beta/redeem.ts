import 'server-only'

import { createAdminClient } from '@/lib/db-client/admin'
import { isPlanSlug } from '@/lib/plans/catalog'
import { normalizeBetaAccessCode } from '@/lib/beta/normalize-code'
import type { BetaAccessCodeRow, RedeemedBetaCode } from '@/lib/beta/types'

export const BETA_CODE_USER_ERROR = 'Código beta inválido ou expirado.'

export function deriveBetaCodeStatus(row: Pick<
  BetaAccessCodeRow,
  'is_active' | 'redeemed_at' | 'code_expires_at'
>): 'available' | 'used' | 'expired' | 'inactive' {
  if (row.redeemed_at) return 'used'
  if (!row.is_active) return 'inactive'
  if (row.code_expires_at && new Date(row.code_expires_at).getTime() < Date.now()) {
    return 'expired'
  }
  return 'available'
}

/** Pré-validação (sem resgatar) — ex.: antes do OAuth. */
export async function lookupBetaCodeForSignup(
  rawCode: string,
): Promise<{ ok: true; id: string } | { ok: false }> {
  const code = normalizeBetaAccessCode(rawCode)
  if (!code || code.length < 3) return { ok: false }

  const supabase = createAdminClient()
  const { data } = await supabase
    .from('beta_access_codes')
    .select('id, is_active, redeemed_at, code_expires_at')
    .eq('code', code)
    .maybeSingle()

  if (!data) return { ok: false }
  if (deriveBetaCodeStatus(data) !== 'available') return { ok: false }
  return { ok: true, id: data.id }
}

/** Resgata código para usuário (atômico via RPC). */
export async function redeemBetaCodeForUser(
  rawCode: string,
  userId: string,
): Promise<RedeemedBetaCode | null> {
  const code = normalizeBetaAccessCode(rawCode)
  if (!code) return null

  const supabase = createAdminClient()
  const { data, error } = await supabase.rpc('redeem_beta_access_code', {
    p_code: code,
    p_user_id: userId,
  })

  if (error || !data?.length) return null

  const row = data[0] as { id: string; plan_slug: string; plan_expires_at: string | null }
  if (!isPlanSlug(row.plan_slug)) return null

  return {
    id: row.id,
    code,
    plan_slug: row.plan_slug,
    plan_expires_at: row.plan_expires_at,
  }
}

/** Resgata pelo ID do cookie pendente (OAuth). */
export async function redeemBetaCodeByIdForUser(
  codeId: string,
  userId: string,
): Promise<RedeemedBetaCode | null> {
  const supabase = createAdminClient()
  const { data: existing } = await supabase
    .from('beta_access_codes')
    .select('code')
    .eq('id', codeId)
    .maybeSingle()

  if (!existing?.code) return null
  return redeemBetaCodeForUser(existing.code, userId)
}

/** Código resgatado aguardando criação do negócio. */
export async function getPendingBetaCodeForUser(userId: string): Promise<RedeemedBetaCode | null> {
  const supabase = createAdminClient()
  const { data } = await supabase
    .from('beta_access_codes')
    .select('id, code, plan_slug, plan_expires_at, redeemed_business_id')
    .eq('redeemed_by_user_id', userId)
    .is('redeemed_business_id', null)
    .order('redeemed_at', { ascending: false })
    .limit(1)
    .maybeSingle()

  if (!data || !isPlanSlug(data.plan_slug)) return null

  return {
    id: data.id,
    code: data.code,
    plan_slug: data.plan_slug,
    plan_expires_at: data.plan_expires_at,
  }
}
