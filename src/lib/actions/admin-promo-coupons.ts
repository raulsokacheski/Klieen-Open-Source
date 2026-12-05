'use server'

import { revalidatePath } from 'next/cache'
import { createAdminClient } from '@/lib/db-client/admin'
import { requireAdmin, logAdminAction } from '@/lib/admin-auth'
import {
  isBenefitType,
  normalizePromoCouponCode,
  type PromoCouponBenefitType,
  type PromoCouponRow,
} from '@/lib/billing/promo-coupons'
import { isAsaasBillablePlan } from '@/lib/billing/asaas/constants'
import type { PlanSlug } from '@/lib/plans/types'

export type PromoCouponFormData = {
  code: string
  name: string
  description: string
  benefit_type: PromoCouponBenefitType
  benefit_amount: number
  duration_months: number
  applicable_plan_slugs: string[] | null
  starts_at: string | null
  ends_at: string | null
  max_redemptions: number | null
  max_redemptions_per_business: number
  is_active: boolean
}

const BILLABLE_PLAN_SLUGS: PlanSlug[] = ['basico', 'pro', 'clinica', 'apoiador']

export async function getAdminPromoCoupons(
  page = 1,
  search = '',
): Promise<{ items: PromoCouponRow[]; total: number }> {
  await requireAdmin('full_access')
  const supabase = createAdminClient()
  const PAGE_SIZE = 20
  const from = (page - 1) * PAGE_SIZE
  const to = from + PAGE_SIZE - 1

  let query = supabase
    .from('promo_coupons')
    .select('*', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(from, to)

  if (search.trim()) {
    const q = search.trim()
    query = query.or(`code.ilike.%${q}%,name.ilike.%${q}%`)
  }

  const { data, count, error } = await query
  if (error) return { items: [], total: 0 }
  return { items: (data ?? []) as PromoCouponRow[], total: count ?? 0 }
}

export async function getAdminPromoCouponById(id: string): Promise<PromoCouponRow | null> {
  await requireAdmin('full_access')
  const supabase = createAdminClient()
  const { data, error } = await supabase.from('promo_coupons').select('*').eq('id', id).single()
  if (error || !data) return null
  return data as PromoCouponRow
}

function parseFormPayload(formData: FormData): PromoCouponFormData | { error: string } {
  const benefitTypeRaw = (formData.get('benefit_type') as string)?.trim()
  if (!isBenefitType(benefitTypeRaw)) {
    return { error: 'Tipo de benefício inválido.' }
  }

  const code = normalizePromoCouponCode((formData.get('code') as string) ?? '')
  if (!code || code.length < 3) return { error: 'Código deve ter ao menos 3 caracteres.' }

  const name = ((formData.get('name') as string) ?? '').trim()
  if (!name) return { error: 'Nome é obrigatório.' }

  const durationMonths = Number(formData.get('duration_months') ?? 1)
  if (!Number.isInteger(durationMonths) || durationMonths < 1 || durationMonths > 12) {
    return { error: 'Duração deve ser entre 1 e 12 meses.' }
  }

  let benefitAmount = Number(formData.get('benefit_amount') ?? 0)
  if (benefitTypeRaw === 'percent_off') {
    if (!Number.isInteger(benefitAmount) || benefitAmount < 1 || benefitAmount > 100) {
      return { error: 'Desconto percentual deve ser entre 1 e 100.' }
    }
  } else if (benefitTypeRaw === 'fixed_amount_off') {
    benefitAmount = Math.round(benefitAmount)
    if (benefitAmount < 1) return { error: 'Valor fixo inválido.' }
  } else {
    benefitAmount = 0
  }

  const plansRaw = formData.getAll('applicable_plan_slugs') as string[]
  const applicablePlans =
    plansRaw.length > 0
      ? plansRaw.filter((s): s is PlanSlug => isAsaasBillablePlan(s))
      : null

  const maxRedemptionsRaw = ((formData.get('max_redemptions') as string) ?? '').trim()
  const maxRedemptions = maxRedemptionsRaw ? Number(maxRedemptionsRaw) : null
  if (maxRedemptions != null && (!Number.isInteger(maxRedemptions) || maxRedemptions < 1)) {
    return { error: 'Limite global inválido.' }
  }

  const maxPerBusiness = Number(formData.get('max_redemptions_per_business') ?? 1)
  if (!Number.isInteger(maxPerBusiness) || maxPerBusiness < 1) {
    return { error: 'Limite por negócio inválido.' }
  }

  const startsAtRaw = ((formData.get('starts_at') as string) ?? '').trim()
  const endsAtRaw = ((formData.get('ends_at') as string) ?? '').trim()
  const startsAt = startsAtRaw ? new Date(startsAtRaw).toISOString() : null
  const endsAt = endsAtRaw ? new Date(endsAtRaw).toISOString() : null

  if (startsAt && endsAt && new Date(endsAt) <= new Date(startsAt)) {
    return { error: 'Data final deve ser posterior à inicial.' }
  }

  return {
    code,
    name,
    description: ((formData.get('description') as string) ?? '').trim(),
    benefit_type: benefitTypeRaw,
    benefit_amount: benefitAmount,
    duration_months: durationMonths,
    applicable_plan_slugs: applicablePlans,
    starts_at: startsAt,
    ends_at: endsAt,
    max_redemptions: maxRedemptions,
    max_redemptions_per_business: maxPerBusiness,
    is_active: formData.get('is_active') === 'true',
  }
}

export async function createPromoCoupon(
  _prev: { error: string } | { success: true } | undefined,
  formData: FormData,
): Promise<{ error: string } | { success: true; id: string }> {
  const admin = await requireAdmin('full_access')
  const supabase = createAdminClient()

  const payload = parseFormPayload(formData)
  if ('error' in payload) return payload

  const { data, error } = await supabase
    .from('promo_coupons')
    .insert({ ...payload, created_by: admin.admin.id })
    .select('id')
    .single()

  if (error) {
    if (error.code === '23505') return { error: 'Este código de cupom já existe.' }
    return { error: 'Erro ao criar cupom.' }
  }

  await logAdminAction({
    adminUserId: admin.admin.id,
    action: 'create_promo_coupon',
    resourceType: 'promo_coupon',
    resourceId: data.id,
    details: { code: payload.code, name: payload.name },
  })

  revalidatePath('/admin/marketing/coupons')
  return { success: true, id: data.id }
}

export async function updatePromoCoupon(
  _prev: { error: string } | { success: true } | undefined,
  formData: FormData,
): Promise<{ error: string } | { success: true }> {
  const admin = await requireAdmin('full_access')
  const supabase = createAdminClient()

  const id = formData.get('id') as string
  if (!id) return { error: 'ID inválido.' }

  const existing = await getAdminPromoCouponById(id)
  if (!existing) return { error: 'Cupom não encontrado.' }

  const payload = parseFormPayload(formData)
  if ('error' in payload) return payload

  if (payload.code !== existing.code) {
    const { count } = await supabase
      .from('promo_coupon_redemptions')
      .select('id', { count: 'exact', head: true })
      .eq('coupon_id', id)

    if ((count ?? 0) > 0) {
      return { error: 'Não é possível alterar o código de um cupom já resgatado.' }
    }
  }

  const { error } = await supabase
    .from('promo_coupons')
    .update({ ...payload, updated_at: new Date().toISOString() })
    .eq('id', id)

  if (error) {
    if (error.code === '23505') return { error: 'Este código de cupom já existe.' }
    return { error: 'Erro ao atualizar cupom.' }
  }

  await logAdminAction({
    adminUserId: admin.admin.id,
    action: 'update_promo_coupon',
    resourceType: 'promo_coupon',
    resourceId: id,
    details: { code: payload.code },
  })

  revalidatePath('/admin/marketing/coupons')
  revalidatePath(`/admin/marketing/coupons/${id}/edit`)
  return { success: true }
}

export async function deletePromoCoupon(id: string): Promise<{ error: string } | { success: true }> {
  const admin = await requireAdmin('full_access')
  const supabase = createAdminClient()

  const { count } = await supabase
    .from('promo_coupon_redemptions')
    .select('id', { count: 'exact', head: true })
    .eq('coupon_id', id)

  if ((count ?? 0) > 0) {
    return { error: 'Não é possível excluir cupom com resgates. Desative-o.' }
  }

  const { error } = await supabase.from('promo_coupons').delete().eq('id', id)
  if (error) return { error: 'Erro ao excluir cupom.' }

  await logAdminAction({
    adminUserId: admin.admin.id,
    action: 'delete_promo_coupon',
    resourceType: 'promo_coupon',
    resourceId: id,
    details: {},
  })

  revalidatePath('/admin/marketing/coupons')
  return { success: true }
}

export async function togglePromoCouponActive(
  id: string,
  isActive: boolean,
): Promise<{ error: string } | { success: true }> {
  const admin = await requireAdmin('full_access')
  const supabase = createAdminClient()

  const { error } = await supabase
    .from('promo_coupons')
    .update({ is_active: isActive, updated_at: new Date().toISOString() })
    .eq('id', id)

  if (error) return { error: 'Erro ao atualizar status.' }

  await logAdminAction({
    adminUserId: admin.admin.id,
    action: isActive ? 'activate_promo_coupon' : 'deactivate_promo_coupon',
    resourceType: 'promo_coupon',
    resourceId: id,
    details: {},
  })

  revalidatePath('/admin/marketing/coupons')
  return { success: true }
}

export async function getBillablePlanSlugsForAdmin(): Promise<PlanSlug[]> {
  await requireAdmin('full_access')
  return BILLABLE_PLAN_SLUGS
}
