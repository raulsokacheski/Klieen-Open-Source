'use server'

import { revalidatePath } from 'next/cache'
import { createAdminClient } from '@/lib/db-client/admin'
import { requireAdmin, logAdminAction } from '@/lib/admin-auth'
import { isPlanSlug } from '@/lib/plans/catalog'
import {
  deriveBetaCodeStatus,
  normalizeBetaAccessCode,
  generateBetaAccessCode,
} from '@/lib/beta'
import type { BetaAccessCodeListItem, BetaAccessCodeRow } from '@/lib/beta/types'
import type { PlanSlug } from '@/lib/plans/types'

const NOTES_MAX = 2000

export type BetaCodeFormData = {
  code: string
  plan_slug: PlanSlug
  plan_expires_at: string | null
  code_expires_at: string | null
  admin_notes: string | null
}

function parseBetaCodeForm(formData: FormData): BetaCodeFormData | { error: string } {
  const code = normalizeBetaAccessCode((formData.get('code') as string) ?? '')
  if (!code || code.length < 3) return { error: 'Código deve ter ao menos 3 caracteres.' }

  const planSlugRaw = String(formData.get('plan_slug') ?? '').trim()
  if (!isPlanSlug(planSlugRaw)) return { error: 'Plano inválido.' }

  const planExpiresRaw = String(formData.get('plan_expires_at') ?? '').trim()
  const codeExpiresRaw = String(formData.get('code_expires_at') ?? '').trim()

  let planExpiresAt: string | null = null
  if (planExpiresRaw) {
    const parsed = new Date(planExpiresRaw)
    if (Number.isNaN(parsed.getTime())) return { error: 'Validade do plano inválida.' }
    planExpiresAt = parsed.toISOString()
  }

  let codeExpiresAt: string | null = null
  if (codeExpiresRaw) {
    const parsed = new Date(codeExpiresRaw)
    if (Number.isNaN(parsed.getTime())) return { error: 'Validade do código inválida.' }
    codeExpiresAt = parsed.toISOString()
  }

  const notesRaw = String(formData.get('admin_notes') ?? '').trim()

  return {
    code,
    plan_slug: planSlugRaw,
    plan_expires_at: planExpiresAt,
    code_expires_at: codeExpiresAt,
    admin_notes: notesRaw ? notesRaw.slice(0, NOTES_MAX) : null,
  }
}

async function enrichBetaCodeRows(rows: BetaAccessCodeRow[]): Promise<BetaAccessCodeListItem[]> {
  if (rows.length === 0) return []

  const supabase = createAdminClient()
  const userIds = [...new Set(rows.map((r) => r.redeemed_by_user_id).filter(Boolean))] as string[]
  const businessIds = [...new Set(rows.map((r) => r.redeemed_business_id).filter(Boolean))] as string[]

  const profilesByUser = new Map<string, string>()
  if (userIds.length > 0) {
    const { data: profiles } = await supabase
      .from('user_profiles')
      .select('user_id, full_name')
      .in('user_id', userIds)
    for (const p of profiles ?? []) {
      profilesByUser.set(p.user_id, p.full_name ?? '')
    }
  }

  const emailsByUser = new Map<string, string | null>()
  await Promise.all(
    userIds.map(async (userId) => {
      const { data } = await supabase.auth.admin.getUserById(userId)
      emailsByUser.set(userId, data.user?.email ?? null)
    }),
  )

  const businessNames = new Map<string, string>()
  if (businessIds.length > 0) {
    const { data: businesses } = await supabase
      .from('businesses')
      .select('id, name')
      .in('id', businessIds)
    for (const b of businesses ?? []) {
      businessNames.set(b.id, b.name)
    }
  }

  return rows.map((row) => ({
    ...row,
    status: deriveBetaCodeStatus(row),
    redeemedUserName: row.redeemed_by_user_id
      ? profilesByUser.get(row.redeemed_by_user_id) ?? null
      : null,
    redeemedUserEmail: row.redeemed_by_user_id
      ? emailsByUser.get(row.redeemed_by_user_id) ?? null
      : null,
    redeemedBusinessName: row.redeemed_business_id
      ? businessNames.get(row.redeemed_business_id) ?? null
      : null,
  }))
}

export async function getAdminBetaAccessCodes(
  page = 1,
  search = '',
): Promise<{ items: BetaAccessCodeListItem[]; total: number }> {
  await requireAdmin('full_access')
  const supabase = createAdminClient()
  const PAGE_SIZE = 20
  const from = (page - 1) * PAGE_SIZE
  const to = from + PAGE_SIZE - 1

  let query = supabase
    .from('beta_access_codes')
    .select('*', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(from, to)

  if (search.trim()) {
    const q = search.trim()
    query = query.or(`code.ilike.%${q}%,admin_notes.ilike.%${q}%`)
  }

  const { data, count, error } = await query
  if (error) return { items: [], total: 0 }

  const items = await enrichBetaCodeRows((data ?? []) as BetaAccessCodeRow[])
  return { items, total: count ?? 0 }
}

export async function createBetaAccessCode(
  _prev: { error: string } | { success: true } | undefined,
  formData: FormData,
): Promise<{ error: string } | { success: true }> {
  const { admin } = await requireAdmin('full_access')
  const supabase = createAdminClient()

  const payload = parseBetaCodeForm(formData)
  if ('error' in payload) return payload

  const { error } = await supabase.from('beta_access_codes').insert({
    ...payload,
    created_by: admin.id,
  })

  if (error) {
    if (error.code === '23505') return { error: 'Este código já existe.' }
    return { error: 'Não foi possível criar o código.' }
  }

  await logAdminAction({
    adminUserId: admin.id,
    action: 'create_beta_access_code',
    resourceType: 'beta_access_code',
    resourceId: payload.code,
    details: { plan_slug: payload.plan_slug },
  })

  revalidatePath('/admin/marketing/beta-codes')
  return { success: true }
}

export async function deactivateBetaAccessCode(codeId: string): Promise<{ error?: string }> {
  const { admin } = await requireAdmin('full_access')
  const supabase = createAdminClient()

  const { data: row } = await supabase
    .from('beta_access_codes')
    .select('id, code, redeemed_at')
    .eq('id', codeId)
    .maybeSingle()

  if (!row) return { error: 'Código não encontrado.' }
  if (row.redeemed_at) return { error: 'Código já utilizado.' }

  const { error } = await supabase
    .from('beta_access_codes')
    .update({ is_active: false, updated_at: new Date().toISOString() })
    .eq('id', codeId)

  if (error) return { error: 'Não foi possível desativar o código.' }

  await logAdminAction({
    adminUserId: admin.id,
    action: 'deactivate_beta_access_code',
    resourceType: 'beta_access_code',
    resourceId: row.id,
    details: { code: row.code },
  })

  revalidatePath('/admin/marketing/beta-codes')
  return {}
}

export async function generateBetaCodeSuggestion(): Promise<string> {
  await requireAdmin('full_access')
  return generateBetaAccessCode()
}
