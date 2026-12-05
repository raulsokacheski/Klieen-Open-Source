'use server'

import { revalidatePath } from 'next/cache'
import { createAdminClient } from '@/lib/db-client/admin'
import { requireAdmin, logAdminAction } from '@/lib/admin-auth'
import { isPlanSlug, PLAN_CATALOG_LIST } from '@/lib/plans/catalog'
import { upsertBusinessPlanFromAdmin } from '@/lib/plans/upsert-business-plan-admin'
import type { PlanSlug } from '@/lib/plans/types'

const NOTES_MAX_LENGTH = 2000

export type AdminBusinessPlanSummary = {
  businessId: string
  businessName: string
  /** Slug do plano (legado do nome do campo). */
  slug: PlanSlug
  planName: string
  expiresAt: string | null
  /** Slug da página pública do negócio. */
  businessSlug: string | null
  email: string | null
  phone: string | null
  city: string | null
  state: string | null
  accountStatus: string | null
  verificationNote: string | null
  suspensionReason: string | null
  createdAt: string
}

export type AdminAssignPlanState = { error: string } | { success: true } | undefined

export async function getSubscriptionPlansForAdmin() {
  await requireAdmin('full_access')
  return PLAN_CATALOG_LIST.map((p) => ({
    slug: p.slug,
    name: p.name,
    priceCents: p.priceCents,
  }))
}

export async function getAdminUsersBusinessPlanSummaries(
  userIds: string[],
): Promise<Record<string, AdminBusinessPlanSummary[]>> {
  if (userIds.length === 0) return {}

  const supabase = createAdminClient()
  const { data: businesses, error: bizErr } = await supabase
    .from('businesses')
    .select(
      'id, name, slug, email, phone, city, state, user_id, created_at, account_status, verification_note, account_suspension_reason',
    )
    .in('user_id', userIds)
    .order('created_at', { ascending: true })

  if (bizErr || !businesses?.length) return {}

  const businessIds = businesses.map((b) => b.id)
  const { data: subs, error: subErr } = await supabase
    .from('business_subscriptions')
    .select(
      `
      business_id,
      expires_at,
      plan:subscription_plans ( slug, name )
    `,
    )
    .in('business_id', businessIds)

  if (subErr) return {}

  const subByBusiness = new Map<string, { slug: PlanSlug; name: string; expiresAt: string | null }>()
  for (const row of subs ?? []) {
    const rawPlan = row.plan as { slug: string; name: string } | { slug: string; name: string }[] | null
    const plan = Array.isArray(rawPlan) ? rawPlan[0] ?? null : rawPlan
    if (!plan || !isPlanSlug(plan.slug)) continue
    subByBusiness.set(row.business_id, {
      slug: plan.slug,
      name: plan.name,
      expiresAt: row.expires_at,
    })
  }

  const out: Record<string, AdminBusinessPlanSummary[]> = {}
  for (const biz of businesses) {
    const plan = subByBusiness.get(biz.id) ?? {
      slug: 'gratis' as PlanSlug,
      name: PLAN_CATALOG_LIST[0]?.name ?? 'Grátis',
      expiresAt: null,
    }
    if (!out[biz.user_id]) out[biz.user_id] = []
    out[biz.user_id].push({
      businessId: biz.id,
      businessName: biz.name,
      slug: plan.slug,
      planName: plan.name,
      expiresAt: plan.expiresAt,
      businessSlug: biz.slug ?? null,
      email: biz.email ?? null,
      phone: biz.phone ?? null,
      city: biz.city ?? null,
      state: biz.state ?? null,
      accountStatus: biz.account_status ?? null,
      verificationNote: biz.verification_note ?? null,
      suspensionReason: biz.account_suspension_reason ?? null,
      createdAt: biz.created_at,
    })
  }
  return out
}

export async function adminAssignBusinessPlan(
  _prev: AdminAssignPlanState,
  formData: FormData,
): Promise<AdminAssignPlanState> {
  let adminRecordId: string
  try {
    const { admin } = await requireAdmin('full_access')
    adminRecordId = admin.id
  } catch {
    return { error: 'Sem permissão para alterar planos.' }
  }

  const businessId = String(formData.get('business_id') ?? '').trim()
  const planSlugRaw = String(formData.get('plan_slug') ?? '').trim()
  const expiresAtRaw = String(formData.get('expires_at') ?? '').trim()
  const notesRaw = String(formData.get('notes') ?? '').trim()

  if (!businessId) return { error: 'Negócio inválido.' }
  if (!isPlanSlug(planSlugRaw)) return { error: 'Plano inválido.' }

  const notes = notesRaw.slice(0, NOTES_MAX_LENGTH) || null

  let expiresAt: string | null = null
  if (planSlugRaw !== 'gratis' && expiresAtRaw) {
    const parsed = new Date(expiresAtRaw)
    if (Number.isNaN(parsed.getTime())) return { error: 'Data de validade inválida.' }
    expiresAt = parsed.toISOString()
  }

  const supabase = createAdminClient()

  const { data: business } = await supabase
    .from('businesses')
    .select('id, name')
    .eq('id', businessId)
    .maybeSingle()

  if (!business) return { error: 'Negócio não encontrado.' }

  const { data: existing } = await supabase
    .from('business_subscriptions')
    .select(
      `
      id,
      plan:subscription_plans ( slug )
    `,
    )
    .eq('business_id', businessId)
    .maybeSingle()

  const fromPlan = (() => {
    const raw = existing?.plan as { slug: string } | { slug: string }[] | null | undefined
    const plan = Array.isArray(raw) ? raw[0] : raw
    return plan && isPlanSlug(plan.slug) ? plan.slug : 'gratis'
  })()

  const ok = await upsertBusinessPlanFromAdmin({
    businessId,
    planSlug: planSlugRaw,
    expiresAt,
    assignedBy: adminRecordId,
    notes,
  })

  if (!ok) return { error: 'Não foi possível atribuir o plano. Tente novamente.' }

  await logAdminAction({
    adminUserId: adminRecordId,
    action: 'assign_plan',
    resourceType: 'business',
    resourceId: businessId,
    details: {
      business_name: business.name,
      from_plan: fromPlan,
      to_plan: planSlugRaw,
      expires_at: expiresAt,
    },
  })

  revalidatePath('/admin/contas')
  revalidatePath('/admin/users')
  revalidatePath('/admin/plans')
  revalidatePath('/settings/plano')
  revalidatePath('/planos')
  return { success: true }
}

export async function filterUserIdsByPlan(
  userIds: string[],
  planSlug: PlanSlug,
): Promise<Set<string>> {
  if (userIds.length === 0) return new Set()

  const supabase = createAdminClient()
  const { data: plan } = await supabase
    .from('subscription_plans')
    .select('id')
    .eq('slug', planSlug)
    .maybeSingle()

  if (!plan) return new Set()

  const { data: businesses } = await supabase
    .from('businesses')
    .select('id, user_id')
    .in('user_id', userIds)

  if (!businesses?.length) return new Set()

  const { data: subs } = await supabase
    .from('business_subscriptions')
    .select('business_id')
    .eq('plan_id', plan.id)
    .in(
      'business_id',
      businesses.map((b) => b.id),
    )

  const matchingBusinessIds = new Set((subs ?? []).map((s) => s.business_id))
  const out = new Set<string>()
  for (const biz of businesses) {
    if (matchingBusinessIds.has(biz.id)) out.add(biz.user_id)
  }
  return out
}

export async function countBusinessesByPlanSlug(): Promise<Partial<Record<PlanSlug, number>>> {
  await requireAdmin()
  const supabase = createAdminClient()
  const counts: Partial<Record<PlanSlug, number>> = {}

  for (const entry of PLAN_CATALOG_LIST) {
    const { data: plan } = await supabase
      .from('subscription_plans')
      .select('id')
      .eq('slug', entry.slug)
      .maybeSingle()
    if (!plan) continue
    const { count } = await supabase
      .from('business_subscriptions')
      .select('business_id', { count: 'exact', head: true })
      .eq('plan_id', plan.id)
    counts[entry.slug] = count ?? 0
  }

  return counts
}

export type AdminPlansOverview = {
  totalBusinesses: number
  planCounts: Partial<Record<PlanSlug, number>>
  paidBusinesses: number
  expiringWithin7Days: number
  expiringWithin30Days: number
}

export async function getAdminPlansOverview(): Promise<AdminPlansOverview> {
  await requireAdmin()
  const supabase = createAdminClient()
  const nowIso = new Date().toISOString()
  const in7Iso = new Date(Date.now() + 7 * 86_400_000).toISOString()
  const in30Iso = new Date(Date.now() + 30 * 86_400_000).toISOString()

  const [{ count: totalBusinesses }, planCounts, exp7, exp30] = await Promise.all([
    supabase.from('businesses').select('id', { count: 'exact', head: true }),
    countBusinessesByPlanSlug(),
    supabase
      .from('business_subscriptions')
      .select('id', { count: 'exact', head: true })
      .not('expires_at', 'is', null)
      .gt('expires_at', nowIso)
      .lte('expires_at', in7Iso),
    supabase
      .from('business_subscriptions')
      .select('id', { count: 'exact', head: true })
      .not('expires_at', 'is', null)
      .gt('expires_at', nowIso)
      .lte('expires_at', in30Iso),
  ])

  const paidBusinesses = PLAN_CATALOG_LIST.filter((p) => p.slug !== 'gratis').reduce(
    (sum, p) => sum + (planCounts[p.slug] ?? 0),
    0,
  )

  return {
    totalBusinesses: totalBusinesses ?? 0,
    planCounts,
    paidBusinesses,
    expiringWithin7Days: exp7.count ?? 0,
    expiringWithin30Days: exp30.count ?? 0,
  }
}

export type AdminExpiringSubscription = {
  businessId: string
  businessName: string
  ownerUserId: string
  ownerEmail: string | null
  planSlug: PlanSlug
  planName: string
  expiresAt: string
  daysLeft: number
  notes: string | null
}

function daysUntilExpiration(expiresAt: string): number {
  const ms = new Date(expiresAt).getTime() - Date.now()
  return Math.max(0, Math.ceil(ms / 86_400_000))
}

async function resolveOwnerEmails(userIds: string[]): Promise<Map<string, string | null>> {
  const supabase = createAdminClient()
  const unique = [...new Set(userIds.map((id) => id.trim()).filter(Boolean))]
  const byUserId = new Map<string, string | null>()

  await Promise.all(
    unique.map(async (userId) => {
      const { data } = await supabase.auth.admin.getUserById(userId)
      const email = data.user?.email?.trim()
      byUserId.set(userId, email && email !== '' ? email : null)
    }),
  )

  return byUserId
}

/** Assinaturas com validade definida que expiram nos próximos N dias (ainda ativas). */
export async function getExpiringBusinessSubscriptions(
  withinDays = 30,
  limit = 100,
): Promise<AdminExpiringSubscription[]> {
  await requireAdmin()
  const supabase = createAdminClient()
  const nowIso = new Date().toISOString()
  const deadlineIso = new Date(Date.now() + withinDays * 86_400_000).toISOString()

  const { data, error } = await supabase
    .from('business_subscriptions')
    .select(
      `
      expires_at,
      notes,
      business:businesses ( id, name, user_id ),
      plan:subscription_plans ( slug, name )
    `,
    )
    .not('expires_at', 'is', null)
    .gt('expires_at', nowIso)
    .lte('expires_at', deadlineIso)
    .order('expires_at', { ascending: true })
    .limit(limit)

  if (error || !data?.length) return []

  const ownerIds: string[] = []
  for (const row of data) {
    const rawBiz = row.business as { user_id?: string } | { user_id?: string }[] | null
    const biz = Array.isArray(rawBiz) ? rawBiz[0] : rawBiz
    if (biz?.user_id) ownerIds.push(biz.user_id)
  }

  const ownerEmails = await resolveOwnerEmails(ownerIds)
  const out: AdminExpiringSubscription[] = []

  for (const row of data) {
    const rawBiz = row.business as { id: string; name: string; user_id: string } | { id: string; name: string; user_id: string }[] | null
    const biz = Array.isArray(rawBiz) ? rawBiz[0] : rawBiz
    const rawPlan = row.plan as { slug: string; name: string } | { slug: string; name: string }[] | null
    const plan = Array.isArray(rawPlan) ? rawPlan[0] : rawPlan
    if (!biz || !plan || !isPlanSlug(plan.slug)) continue

    out.push({
      businessId: biz.id,
      businessName: biz.name,
      ownerUserId: biz.user_id,
      ownerEmail: ownerEmails.get(biz.user_id) ?? null,
      planSlug: plan.slug,
      planName: plan.name,
      expiresAt: row.expires_at,
      daysLeft: daysUntilExpiration(row.expires_at),
      notes: row.notes,
    })
  }

  return out
}
