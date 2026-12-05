'use server'

import { revalidatePath } from 'next/cache'
import { createAdminClient } from '@/lib/db-client/admin'
import { requireAdmin, logAdminAction } from '@/lib/admin-auth'
import { filterUserIdsByPlan } from '@/lib/actions/admin-plans'
import { isPlanSlug } from '@/lib/plans/catalog'
import { sinceToIso, type AdminSinceFilter } from '@/lib/admin-growth'
import {
  buildDeliveryNote,
  evolution,
  sendWhatsAppText,
} from '@/lib/messaging'
import { formatMessagingProviderLabel } from '@/lib/messaging/provider-label'
import { resolveMessagingProviderId } from '@/lib/messaging/provider'
import {
  fetchEvolutionInstanceConnectedDigits,
  formatConnectedWhatsAppDisplay,
} from '@/lib/messaging/sync-connected-phone'

const {
  evolutionConnectInstance,
  evolutionConnectionState,
  evolutionCreateInstance,
  evolutionDeleteInstance,
  evolutionFetchInstances,
  extractQrBase64FromConnectPayload,
  getManagedEvolutionConfig,
  getOfficialEvolutionConfig,
  instanceRowApiKey,
  instanceRowName,
  parseInstancesPayload,
} = evolution

// ─── Types ───────────────────────────────────────────────────────────────────

type ActionResult = { error: string } | { success: true }
type CronDebugResult = { error: string } | { success: true; updated: number }

// ─── Dashboard stats ─────────────────────────────────────────────────────────

export async function getAdminStats() {
  await requireAdmin()
  const supabase = createAdminClient()

  const [businesses, users, bookings, pendingBookings] = await Promise.all([
    supabase.from('businesses').select('id', { count: 'exact', head: true }),
    supabase.from('user_profiles').select('user_id', { count: 'exact', head: true }),
    supabase.from('booking_requests').select('id', { count: 'exact', head: true }),
    supabase
      .from('booking_requests')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'pending'),
  ])

  return {
    businesses: businesses.count ?? 0,
    users: users.count ?? 0,
    bookings: bookings.count ?? 0,
    pendingBookings: pendingBookings.count ?? 0,
  }
}

// ─── Growth metrics ───────────────────────────────────────────────────────────

export type AdminGrowthCounts = {
  newUsers7d: number
  newBusinesses7d: number
  usersNeverSignedIn7d: number
  usersUnverified7d: number
}

export type AdminRecentSignupItem =
  | {
      type: 'user'
      id: string
      title: string
      subtitle: string
      created_at: string
      href: string
      email?: string
    }
  | {
      type: 'business'
      id: string
      title: string
      subtitle: string
      created_at: string
      href: string
      slug: string
    }

async function enrichAuthUsers(
  supabase: ReturnType<typeof createAdminClient>,
  profiles: { user_id: string; full_name: string | null; created_at: string; is_business_account: boolean | null }[]
) {
  const enriched = await Promise.all(
    profiles.map(async (p) => {
      const { data, error } = await supabase.auth.admin.getUserById(p.user_id)
      if (error || !data.user) {
        return {
          id: p.user_id,
          email: '',
          full_name: p.full_name ?? '',
          created_at: p.created_at,
          last_sign_in_at: null as string | null,
          email_confirmed: false,
          is_business_account: !!p.is_business_account,
        }
      }
      const u = data.user
      return {
        id: u.id,
        email: u.email ?? '',
        full_name: (u.user_metadata?.full_name as string) || p.full_name || '',
        created_at: p.created_at,
        last_sign_in_at: u.last_sign_in_at ?? null,
        email_confirmed: !!u.email_confirmed_at,
        is_business_account: !!p.is_business_account,
      }
    })
  )
  return enriched
}

/** Admin API v2 não expõe lookup direto por e-mail — busca paginada em auth.users. */
async function findAuthUserByEmail(
  supabase: ReturnType<typeof createAdminClient>,
  email: string
) {
  const normalized = email.toLowerCase()
  const PAGE_SIZE = 1000
  const MAX_PAGES = 10

  for (let page = 1; page <= MAX_PAGES; page++) {
    const { data: batch, error } = await supabase.auth.admin.listUsers({
      page,
      perPage: PAGE_SIZE,
    })
    if (error) return null
    const found = batch.users.find((u) => u.email?.toLowerCase() === normalized)
    if (found) return found
    if (batch.users.length < PAGE_SIZE) break
  }

  return null
}

export async function getAdminGrowthCounts(): Promise<AdminGrowthCounts> {
  await requireAdmin()
  const supabase = createAdminClient()
  const sinceIso = sinceToIso('7d')!

  const [usersRes, businessesRes] = await Promise.all([
    supabase
      .from('user_profiles')
      .select('user_id', { count: 'exact', head: true })
      .gte('created_at', sinceIso),
    supabase
      .from('businesses')
      .select('id', { count: 'exact', head: true })
      .gte('created_at', sinceIso),
  ])

  const { data: recentProfileRows } = await supabase
    .from('user_profiles')
    .select('user_id, full_name, created_at, is_business_account')
    .gte('created_at', sinceIso)

  const enriched = await enrichAuthUsers(supabase, recentProfileRows ?? [])

  let usersNeverSignedIn7d = 0
  let usersUnverified7d = 0
  for (const u of enriched) {
    if (!u.last_sign_in_at) usersNeverSignedIn7d++
    if (!u.email_confirmed) usersUnverified7d++
  }

  return {
    newUsers7d: usersRes.count ?? 0,
    newBusinesses7d: businessesRes.count ?? 0,
    usersNeverSignedIn7d,
    usersUnverified7d,
  }
}

export async function getAdminRecentSignups(
  page = 1,
  tab: 'all' | 'users' | 'businesses' = 'all'
) {
  await requireAdmin()
  const supabase = createAdminClient()
  const sinceIso = sinceToIso('7d')!
  const limit = 20

  const [profilesRes, businessesRes] = await Promise.all([
    tab !== 'businesses'
      ? supabase
          .from('user_profiles')
          .select('user_id, full_name, created_at, is_business_account')
          .gte('created_at', sinceIso)
          .order('created_at', { ascending: false })
      : Promise.resolve({ data: [] as { user_id: string; full_name: string | null; created_at: string; is_business_account: boolean | null }[] }),
    tab !== 'users'
      ? supabase
          .from('businesses')
          .select('id, name, slug, city, state, created_at')
          .gte('created_at', sinceIso)
          .order('created_at', { ascending: false })
      : Promise.resolve({ data: [] as { id: string; name: string; slug: string; city: string | null; state: string | null; created_at: string }[] }),
  ])

  const profiles = profilesRes.data ?? []
  const businesses = businessesRes.data ?? []

  const enrichedUsers = tab !== 'businesses'
    ? await enrichAuthUsers(supabase, profiles)
    : []

  type TimelineRow = AdminRecentSignupItem & { sortKey: string }

  const userItems: TimelineRow[] = enrichedUsers.map((u) => ({
    type: 'user' as const,
    id: u.id,
    title: u.full_name || u.email || 'Usuário sem nome',
    subtitle: u.is_business_account ? 'Conta empresa' : 'Conta pessoal',
    created_at: u.created_at,
    href: `/admin/contas?q=${encodeURIComponent(u.email || u.full_name)}`,
    email: u.email || undefined,
    sortKey: u.created_at,
  }))

  const businessItems: TimelineRow[] = businesses.map((b) => ({
    type: 'business' as const,
    id: b.id,
    title: b.name,
    subtitle: [b.city, b.state].filter(Boolean).join(', ') || `/${b.slug}`,
    created_at: b.created_at,
    href: `/${b.slug}`,
    slug: b.slug,
    sortKey: b.created_at,
  }))

  const merged = [...userItems, ...businessItems].sort(
    (a, b) => new Date(b.sortKey).getTime() - new Date(a.sortKey).getTime()
  )

  const total = merged.length
  const offset = (page - 1) * limit
  const items = merged.slice(offset, offset + limit).map(({ sortKey: _sk, ...item }) => item)

  return { items, total }
}

// ─── Businesses ───────────────────────────────────────────────────────────────

export type AdminBusinessFilters = {
  search?: string
  since?: AdminSinceFilter
}

export async function getAdminBusinesses(page = 1, filters: AdminBusinessFilters = {}) {
  await requireAdmin()
  const supabase = createAdminClient()
  const limit = 20
  const offset = (page - 1) * limit
  const search = filters.search?.trim() ?? ''
  const sinceIso = filters.since ? sinceToIso(filters.since) : null

  let query = supabase
    .from('businesses')
    .select(
      'id, name, slug, email, phone, city, state, user_id, created_at, account_status, verification_note, account_suspension_reason',
      { count: 'exact' }
    )
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1)

  if (search) {
    query = query.or(`name.ilike.%${search}%,slug.ilike.%${search}%,email.ilike.%${search}%`)
  }
  if (sinceIso) {
    query = query.gte('created_at', sinceIso)
  }

  const { data, count, error } = await query
  if (error) return { businesses: [], total: 0 }
  return { businesses: data ?? [], total: count ?? 0 }
}

export async function getAdminBusinessFilterCounts() {
  await requireAdmin()
  const supabase = createAdminClient()
  const since7d = sinceToIso('7d')!
  const since30d = sinceToIso('30d')!

  const [all, last7d, last30d] = await Promise.all([
    supabase.from('businesses').select('id', { count: 'exact', head: true }),
    supabase.from('businesses').select('id', { count: 'exact', head: true }).gte('created_at', since7d),
    supabase.from('businesses').select('id', { count: 'exact', head: true }).gte('created_at', since30d),
  ])

  return {
    all: all.count ?? 0,
    '7d': last7d.count ?? 0,
    '30d': last30d.count ?? 0,
  }
}

export async function getAdminBusinessDetail(businessId: string) {
  await requireAdmin()
  const supabase = createAdminClient()

  const [business, services, professionals, bookings] = await Promise.all([
    supabase.from('businesses').select('*').eq('id', businessId).single(),
    supabase.from('business_services').select('*').eq('business_id', businessId),
    supabase.from('business_professionals').select('*').eq('business_id', businessId),
    supabase
      .from('booking_requests')
      .select('id, status, preferred_date, created_at', { count: 'exact' })
      .eq('business_id', businessId)
      .order('created_at', { ascending: false })
      .limit(10),
  ])

  return {
    business: business.data,
    services: services.data ?? [],
    professionals: professionals.data ?? [],
    recentBookings: bookings.data ?? [],
    totalBookings: bookings.count ?? 0,
  }
}

// ─── Users ────────────────────────────────────────────────────────────────────

export type AdminUserFilters = {
  search?: string
  since?: AdminSinceFilter
  emailVerified?: 'true' | 'false' | 'all'
  neverSignedIn?: boolean
  accountType?: 'business' | 'personal' | 'all'
  plan?: string
}

async function applyPlanFilter<T extends { id: string }>(
  users: T[],
  planSlug: string | undefined,
): Promise<T[]> {
  if (!planSlug || planSlug === 'all' || !isPlanSlug(planSlug)) return users
  const ids = await filterUserIdsByPlan(
    users.map((u) => u.id),
    planSlug,
  )
  return users.filter((u) => ids.has(u.id))
}

/** Owners whose business name/slug/email matches the search term. */
async function findOwnerIdsByBusinessSearch(
  supabase: ReturnType<typeof createAdminClient>,
  search: string,
): Promise<string[]> {
  const term = search.trim()
  if (!term) return []
  const { data } = await supabase
    .from('businesses')
    .select('user_id')
    .or(`name.ilike.%${term}%,slug.ilike.%${term}%,email.ilike.%${term}%`)
    .limit(200)
  return [...new Set((data ?? []).map((b) => b.user_id).filter(Boolean))]
}

async function loadProfilesByUserIds(
  supabase: ReturnType<typeof createAdminClient>,
  userIds: string[],
): Promise<{ user_id: string; full_name: string | null; created_at: string; is_business_account: boolean | null }[]> {
  if (userIds.length === 0) return []
  const { data } = await supabase
    .from('user_profiles')
    .select('user_id, full_name, created_at, is_business_account')
    .in('user_id', userIds)
  return data ?? []
}

export async function getAdminUsers(page = 1, filters: AdminUserFilters = {}) {
  await requireAdmin()
  const supabase = createAdminClient()
  const limit = 20
  const search = filters.search?.trim() ?? ''
  const sinceIso = filters.since ? sinceToIso(filters.since) : null
  const planFilter = filters.plan
  const needsAuthFilter =
    filters.neverSignedIn === true ||
    filters.emailVerified === 'true' ||
    filters.emailVerified === 'false'

  if (search.includes('@')) {
    const u = await findAuthUserByEmail(supabase, search)
    if (!u) return { users: [], total: 0 }
    const { data: profile } = await supabase
      .from('user_profiles')
      .select('created_at, is_business_account')
      .eq('user_id', u.id)
      .maybeSingle()

    const user = {
      id: u.id,
      email: u.email ?? '',
      full_name: (u.user_metadata?.full_name as string) ?? '',
      created_at: profile?.created_at ?? u.created_at,
      last_sign_in_at: u.last_sign_in_at ?? null,
      email_confirmed: !!u.email_confirmed_at,
      is_business_account: !!profile?.is_business_account,
    }

    if (sinceIso && new Date(user.created_at).getTime() < new Date(sinceIso).getTime()) {
      return { users: [], total: 0 }
    }
    if (filters.neverSignedIn && user.last_sign_in_at) return { users: [], total: 0 }
    if (filters.emailVerified === 'true' && !user.email_confirmed) return { users: [], total: 0 }
    if (filters.emailVerified === 'false' && user.email_confirmed) return { users: [], total: 0 }
    if (filters.accountType === 'business' && !user.is_business_account) return { users: [], total: 0 }
    if (filters.accountType === 'personal' && user.is_business_account) return { users: [], total: 0 }

    const planFiltered = await applyPlanFilter([user], planFilter)
    return { users: planFiltered, total: planFiltered.length }
  }

  // Text search may match profiles and/or businesses — merge owner accounts.
  if (search) {
    const ownerIdsFromBiz = await findOwnerIdsByBusinessSearch(supabase, search)

    let profileQuery = supabase
      .from('user_profiles')
      .select('user_id, full_name, created_at, is_business_account, phone')
      .order('created_at', { ascending: false })
      .limit(500)

    if (sinceIso) profileQuery = profileQuery.gte('created_at', sinceIso)
    if (filters.accountType === 'business') profileQuery = profileQuery.eq('is_business_account', true)
    if (filters.accountType === 'personal') profileQuery = profileQuery.eq('is_business_account', false)
    profileQuery = profileQuery.or(`full_name.ilike.%${search}%,phone.ilike.%${search}%`)

    const { data: nameProfiles } = await profileQuery
    const byId = new Map<string, { user_id: string; full_name: string | null; created_at: string; is_business_account: boolean | null }>()
    for (const p of nameProfiles ?? []) byId.set(p.user_id, p)

    const missingOwnerIds = ownerIdsFromBiz.filter((id) => !byId.has(id))
    const extraProfiles = await loadProfilesByUserIds(supabase, missingOwnerIds)
    for (const p of extraProfiles) {
      if (sinceIso && new Date(p.created_at).getTime() < new Date(sinceIso).getTime()) continue
      if (filters.accountType === 'business' && !p.is_business_account) continue
      if (filters.accountType === 'personal' && p.is_business_account) continue
      byId.set(p.user_id, p)
    }

    const mergedProfiles = [...byId.values()].sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime(),
    )
    let enriched = await enrichAuthUsers(supabase, mergedProfiles)

    if (needsAuthFilter) {
      enriched = enriched.filter((u) => {
        if (filters.neverSignedIn && u.last_sign_in_at) return false
        if (filters.emailVerified === 'true' && !u.email_confirmed) return false
        if (filters.emailVerified === 'false' && u.email_confirmed) return false
        return true
      })
    }

    enriched = await applyPlanFilter(enriched, planFilter)
    const total = enriched.length
    const offset = (page - 1) * limit
    return { users: enriched.slice(offset, offset + limit), total }
  }

  if (needsAuthFilter) {
    let query = supabase
      .from('user_profiles')
      .select('user_id, full_name, created_at, is_business_account, phone')
      .order('created_at', { ascending: false })
      .limit(500)

    if (sinceIso) query = query.gte('created_at', sinceIso)
    if (filters.accountType === 'business') query = query.eq('is_business_account', true)
    if (filters.accountType === 'personal') query = query.eq('is_business_account', false)

    const { data: profiles } = await query
    const enriched = await enrichAuthUsers(supabase, profiles ?? [])
    let filtered = enriched.filter((u) => {
      if (filters.neverSignedIn && u.last_sign_in_at) return false
      if (filters.emailVerified === 'true' && !u.email_confirmed) return false
      if (filters.emailVerified === 'false' && u.email_confirmed) return false
      return true
    })

    filtered = await applyPlanFilter(filtered, planFilter)

    const total = filtered.length
    const offset = (page - 1) * limit
    return { users: filtered.slice(offset, offset + limit), total }
  }

  let query = supabase
    .from('user_profiles')
    .select('user_id, full_name, created_at, is_business_account, phone', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range((page - 1) * limit, (page - 1) * limit + limit - 1)

  if (sinceIso) query = query.gte('created_at', sinceIso)
  if (filters.accountType === 'business') query = query.eq('is_business_account', true)
  if (filters.accountType === 'personal') query = query.eq('is_business_account', false)

  const { data: profiles, count, error } = await query
  if (error) return { users: [], total: 0 }

  let users = await enrichAuthUsers(supabase, profiles ?? [])

  if (planFilter && planFilter !== 'all' && isPlanSlug(planFilter)) {
    users = await applyPlanFilter(users, planFilter)
    return { users, total: users.length }
  }

  return { users, total: count ?? 0 }
}

export async function getAdminUserFilterCounts() {
  await requireAdmin()
  const supabase = createAdminClient()
  const since7d = sinceToIso('7d')!
  const since30d = sinceToIso('30d')!

  const [all, last7d, last30d, businessAccounts] = await Promise.all([
    supabase.from('user_profiles').select('user_id', { count: 'exact', head: true }),
    supabase.from('user_profiles').select('user_id', { count: 'exact', head: true }).gte('created_at', since7d),
    supabase.from('user_profiles').select('user_id', { count: 'exact', head: true }).gte('created_at', since30d),
    supabase.from('user_profiles').select('user_id', { count: 'exact', head: true }).eq('is_business_account', true),
  ])

  const growth = await getAdminGrowthCounts()

  return {
    all: all.count ?? 0,
    '7d': last7d.count ?? 0,
    '30d': last30d.count ?? 0,
    never_signed_in: growth.usersNeverSignedIn7d,
    unverified: growth.usersUnverified7d,
    business: businessAccounts.count ?? 0,
  }
}

// ─── Bookings ─────────────────────────────────────────────────────────────────

export async function getAdminBookings(
  page = 1,
  filters: { status?: string; businessId?: string; search?: string } = {}
) {
  await requireAdmin()
  const supabase = createAdminClient()
  const limit = 20
  const offset = (page - 1) * limit

  let query = supabase
    .from('booking_requests')
    .select(
      `id, patient_name, patient_phone, preferred_date, preferred_time,
       status, service_name, professional_name, created_at,
       business_id, businesses(name, slug)`,
      { count: 'exact' }
    )
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1)

  if (filters.status) query = query.eq('status', filters.status)
  if (filters.businessId) query = query.eq('business_id', filters.businessId)
  if (filters.search?.trim()) {
    query = query.or(
      `patient_name.ilike.%${filters.search}%,patient_phone.ilike.%${filters.search}%`
    )
  }

  const { data, count, error } = await query
  if (error) return { bookings: [], total: 0 }
  return { bookings: data ?? [], total: count ?? 0 }
}

// ─── Support queue ────────────────────────────────────────────────────────────

export async function getAdminSupportQueue(page = 1) {
  await requireAdmin()
  const supabase = createAdminClient()
  const limit = 20
  const offset = (page - 1) * limit

  // Support queue = pending bookings older than 24h (may need attention)
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()

  const { data, count, error } = await supabase
    .from('booking_requests')
    .select(
      `id, patient_name, patient_phone, preferred_date, preferred_time,
       status, service_name, notes, created_at,
       business_id, businesses(name, slug)`,
      { count: 'exact' }
    )
    .eq('status', 'pending')
    .lt('created_at', cutoff)
    .order('created_at', { ascending: true })
    .range(offset, offset + limit - 1)

  if (error) return { items: [], total: 0 }
  return { items: data ?? [], total: count ?? 0 }
}

// ─── Admin user management (full_access only) ─────────────────────────────────

export async function getAdminAdmins() {
  const { userId } = await requireAdmin('full_access')
  const supabase = createAdminClient()

  const { data, error } = await supabase
    .from('admin_users')
    .select('id, user_id, role, is_active, created_at')
    .order('created_at', { ascending: false })

  if (error) return []

  // Enrich with email from auth.users
  const enriched = await Promise.all(
    (data ?? []).map(async (admin) => {
      const { data: authUser } = await supabase.auth.admin.getUserById(admin.user_id)
      return {
        ...admin,
        email: authUser.user?.email ?? '',
      }
    })
  )

  return enriched
}

export async function adminCreateAdmin(
  email: string,
  role: 'full_access' | 'support_access'
): Promise<ActionResult> {
  const { userId } = await requireAdmin('full_access')
  const supabase = createAdminClient()

  // Find user by email via bounded paginated listing
  // (Supabase Admin API v2 has no direct lookup-by-email endpoint)
  const PAGE_SIZE = 1000
  const MAX_PAGES = 10
  let targetUser: { id: string; email?: string } | undefined
  for (let page = 1; page <= MAX_PAGES; page++) {
    const { data: batch, error: searchError } = await supabase.auth.admin.listUsers({
      page,
      perPage: PAGE_SIZE,
    })
    if (searchError) return { error: 'Failed to search users' }
    targetUser = batch.users.find((u) => u.email?.toLowerCase() === email.toLowerCase())
    if (targetUser || batch.users.length < PAGE_SIZE) break
  }
  if (!targetUser) return { error: 'User not found with that email' }

  // Upsert admin record
  const { error } = await supabase
    .from('admin_users')
    .upsert(
      {
        user_id: targetUser.id,
        role,
        is_active: true,
        created_by: userId,
      },
      { onConflict: 'user_id' }
    )

  if (error) return { error: 'Failed to create admin' }

  await logAdminAction({
    adminUserId: userId,
    action: 'create_admin',
    resourceType: 'admin_user',
    resourceId: targetUser.id,
    details: { email, role },
  })

  revalidatePath('/admin/admins')
  return { success: true }
}

export async function adminUpdateAdminRole(
  adminId: string,
  role: 'full_access' | 'support_access'
): Promise<ActionResult> {
  const { userId } = await requireAdmin('full_access')
  const supabase = createAdminClient()

  const { error } = await supabase
    .from('admin_users')
    .update({ role })
    .eq('id', adminId)

  if (error) return { error: 'Failed to update role' }

  await logAdminAction({
    adminUserId: userId,
    action: 'update_admin_role',
    resourceType: 'admin_user',
    resourceId: adminId,
    details: { role },
  })

  revalidatePath('/admin/admins')
  return { success: true }
}

export async function adminDeactivateAdmin(adminId: string): Promise<ActionResult> {
  const { userId, admin } = await requireAdmin('full_access')
  const supabase = createAdminClient()

  // Prevent self-deactivation
  if (admin.id === adminId) {
    return { error: 'You cannot deactivate your own admin account' }
  }

  const { error } = await supabase
    .from('admin_users')
    .update({ is_active: false })
    .eq('id', adminId)

  if (error) return { error: 'Failed to deactivate admin' }

  await logAdminAction({
    adminUserId: userId,
    action: 'deactivate_admin',
    resourceType: 'admin_user',
    resourceId: adminId,
  })

  revalidatePath('/admin/admins')
  return { success: true }
}

// ─── Audit logs (full_access only) ────────────────────────────────────────────

export async function getAdminAuditLogs(page = 1) {
  await requireAdmin('full_access')
  const supabase = createAdminClient()
  const limit = 50
  const offset = (page - 1) * limit

  const { data, count, error } = await supabase
    .from('admin_audit_logs')
    .select('*', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1)

  if (error) return { logs: [], total: 0 }
  return { logs: data ?? [], total: count ?? 0 }
}

export type BookingNativeNotificationLogView = {
  id: string
  created_at: string
  business_id: string
  business_name: string
  business_slug: string | null
  business_email: string | null
  /** E-mail de login (auth) do dono da conta — útil para identificar a clínica no admin. */
  business_owner_email: string | null
  business_user_id: string | null
  business_phone: string | null
  business_whatsapp: string | null
  booking_request_id: string | null
  patient_name: string | null
  patient_phone: string | null
  professional_name: string | null
  professional_phone: string | null
  current_delivery_origin: 'client_whatsapp' | 'klieen_official'
  /** Ex.: Evolution — para exibir no bloco De. */
  messaging_provider_label: string
  /** Instância Evolution usada no envio (oficial ou do cliente). */
  sender_instance_name: string | null
  /** WhatsApp do remetente (cadastro da clínica ou número da instância oficial conectada). */
  sender_phone_display: string | null
  webhook_event: string
  audience: string
  status: string
  error_message: string | null
  recipient_sent: string | null
  delivery_note: string | null
  /** Texto enviado ao WhatsApp (null em registros antigos ou quando não houve tentativa de envio). */
  message_body: string | null
}

type BookingNativeNotificationLogsDeleteResult =
  | { error: string }
  | { success: true; deleted: number; message: string }

export type BookingNativeLogAccountOption = {
  id: string
  name: string
  slug: string | null
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function isValidUuid(value: string): boolean {
  return UUID_RE.test(value.trim())
}

/** WhatsApp do cadastro da clínica (campo `businesses.whatsapp` — sem fallback para telefone fixo). */
function resolveSenderPhoneDisplay(params: {
  deliveryOrigin: 'client_whatsapp' | 'klieen_official'
  integrationConnectedDigits: string | null
  officialConnectedDigits: string | null
}): string | null {
  if (params.deliveryOrigin === 'client_whatsapp') {
    return formatConnectedWhatsAppDisplay(params.integrationConnectedDigits)
  }
  return formatConnectedWhatsAppDisplay(params.officialConnectedDigits)
}

async function getOfficialConnectedWhatsAppDigits(): Promise<string | null> {
  const supabase = createAdminClient()
  const { data } = await supabase
    .from('klieen_official_evolution')
    .select('connected_whatsapp_digits')
    .eq('id', 1)
    .maybeSingle()
  const digits = data?.connected_whatsapp_digits
  return digits != null && String(digits).trim() !== '' ? String(digits).trim() : null
}

async function setOfficialConnectedWhatsAppDigits(digits: string | null): Promise<void> {
  const supabase = createAdminClient()
  await supabase.from('klieen_official_evolution').upsert(
    {
      id: 1,
      connected_whatsapp_digits: digits,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'id' },
  )
}

async function syncOfficialConnectedWhatsAppFromEvolution(): Promise<string | null> {
  const official = await getOfficialEvolutionConfig()
  const managed = await getManagedEvolutionConfig()
  if (!official || !managed) {
    await setOfficialConnectedWhatsAppDigits(null)
    return null
  }
  const st = await evolutionConnectionState(managed, official.instanceName)
  if (!st.ok || !st.data.connected) {
    await setOfficialConnectedWhatsAppDigits(null)
    return null
  }
  const digits = await fetchEvolutionInstanceConnectedDigits(managed, official.instanceName)
  await setOfficialConnectedWhatsAppDigits(digits)
  return digits
}

async function resolveAuthEmailsByUserId(
  supabase: ReturnType<typeof createAdminClient>,
  userIds: string[],
): Promise<Map<string, string | null>> {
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

/** Contas (clínicas) que já possuem ao menos um registro no log nativo. */
export async function getBookingNativeLogAccountFilterOptions(): Promise<
  BookingNativeLogAccountOption[]
> {
  await requireAdmin('full_access')
  const supabase = createAdminClient()

  type Row = {
    business_id: string
    businesses:
      | { name: string | null; slug: string | null }
      | Array<{ name: string | null; slug: string | null }>
      | null
  }

  const { data, error } = await supabase
    .from('booking_native_notification_logs')
    .select('business_id, businesses(name, slug)')

  if (error) {
    console.error('[getBookingNativeLogAccountFilterOptions]', error.message)
    return []
  }

  const byId = new Map<string, BookingNativeLogAccountOption>()
  for (const row of (data ?? []) as Row[]) {
    const id = String(row.business_id ?? '').trim()
    if (!id || byId.has(id)) continue
    const embed = row.businesses
    const b = Array.isArray(embed) ? embed[0] : embed
    const name =
      b?.name != null && String(b.name).trim() !== '' ? String(b.name).trim() : '—'
    const slug = b?.slug != null && String(b.slug).trim() !== '' ? String(b.slug).trim() : null
    byId.set(id, { id, name, slug })
  }

  return Array.from(byId.values()).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
}

/** Evolução WhatsApp nativo — tentativas de envio por evento/pedido (full_access). */
export async function getBookingNativeNotificationLogs(
  page = 1,
  businessId?: string | null,
): Promise<{ logs: BookingNativeNotificationLogView[]; total: number }> {
  await requireAdmin('full_access')
  const supabase = createAdminClient()
  const limit = 50
  const offset = (page - 1) * limit

  /** Embed FK: Supabase TS pode inferir como objeto ou array de um elemento. */
  type BusinessesEmbed =
    | {
        name: string | null
        slug: string | null
        email: string | null
        user_id: string | null
        phone: string | null
        whatsapp: string | null
      }
    | Array<{
        name: string | null
        slug: string | null
        email: string | null
        user_id: string | null
        phone: string | null
        whatsapp: string | null
      }>
    | null

  type RowJoin = {
    id: string
    created_at: string
    business_id: string
    booking_request_id: string | null
    webhook_event: string
    audience: string
    status: string
    error_message: string | null
    recipient_sent: string | null
    delivery_note: string | null
    message_body: string | null
    businesses: BusinessesEmbed
  }

  function embedBusinessRow(b: BusinessesEmbed | undefined): {
    name: string
    slug: string | null
    email: string | null
    userId: string | null
    phone: string | null
    whatsapp: string | null
  } {
    if (b == null) {
      return {
        name: '—',
        slug: null,
        email: null,
        userId: null,
        phone: null,
        whatsapp: null,
      }
    }
    const row = Array.isArray(b) ? b[0] : b
    const n = row?.name
    return {
      name: n != null && String(n).trim() !== '' ? String(n).trim() : '—',
      slug: row?.slug != null && String(row.slug).trim() !== '' ? String(row.slug).trim() : null,
      email: row?.email != null && String(row.email).trim() !== '' ? String(row.email).trim() : null,
      userId: row?.user_id != null && String(row.user_id).trim() !== '' ? String(row.user_id).trim() : null,
      phone: row?.phone != null && String(row.phone).trim() !== '' ? String(row.phone).trim() : null,
      whatsapp: row?.whatsapp != null && String(row.whatsapp).trim() !== '' ? String(row.whatsapp).trim() : null,
    }
  }

  const contaId =
    businessId != null && String(businessId).trim() !== '' && isValidUuid(String(businessId))
      ? String(businessId).trim()
      : null

  let logsQuery = supabase
    .from('booking_native_notification_logs')
    .select(
      `id, created_at, business_id, booking_request_id,
       webhook_event, audience, status, error_message,
       recipient_sent, delivery_note, message_body,
       businesses(name, slug, email, user_id, phone, whatsapp)`,
      { count: 'exact' },
    )

  if (contaId) {
    logsQuery = logsQuery.eq('business_id', contaId)
  }

  const { data, count, error } = await logsQuery
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1)

  if (error) {
    console.error('[getBookingNativeNotificationLogs]', error.message)
    return { logs: [], total: 0 }
  }

  const rows = (data ?? []) as RowJoin[]
  const bookingRequestIds = Array.from(
    new Set(rows.map((row) => row.booking_request_id).filter((id): id is string => Boolean(id))),
  )
  const businessIds = Array.from(new Set(rows.map((row) => row.business_id).filter(Boolean)))

  const bookingRequestsById = new Map<string, {
    patient_name: string | null
    patient_phone: string | null
    professional_id: string | null
    professional_name: string | null
  }>()

  if (bookingRequestIds.length > 0) {
    const { data: bookingRows } = await supabase
      .from('booking_requests')
      .select('id, patient_name, patient_phone, professional_id, professional_name')
      .in('id', bookingRequestIds)

    for (const row of bookingRows ?? []) {
      bookingRequestsById.set(String(row.id), {
        patient_name: row.patient_name != null ? String(row.patient_name) : null,
        patient_phone: row.patient_phone != null ? String(row.patient_phone) : null,
        professional_id: row.professional_id != null ? String(row.professional_id) : null,
        professional_name: row.professional_name != null ? String(row.professional_name) : null,
      })
    }
  }

  const professionalIds = Array.from(
    new Set(
      Array.from(bookingRequestsById.values())
        .map((row) => row.professional_id)
        .filter((id): id is string => Boolean(id)),
    ),
  )

  const professionalPhonesById = new Map<string, string | null>()
  if (professionalIds.length > 0) {
    const { data: professionalRows } = await supabase
      .from('business_professional_private')
      .select('professional_id, phone')
      .in('professional_id', professionalIds)

    for (const row of professionalRows ?? []) {
      professionalPhonesById.set(
        String(row.professional_id),
        row.phone != null && String(row.phone).trim() !== '' ? String(row.phone).trim() : null,
      )
    }
  }

  const deliveryOriginByBusinessId = new Map<string, 'client_whatsapp' | 'klieen_official'>()
  const clientInstanceByBusinessId = new Map<string, string | null>()
  const connectedDigitsByBusinessId = new Map<string, string | null>()
  if (businessIds.length > 0) {
    const { data: integrationRows } = await supabase
      .from('business_evolution_integrations')
      .select('business_id, wa_enabled, instance_name, connected_whatsapp_digits')
      .in('business_id', businessIds)

    for (const row of integrationRows ?? []) {
      const businessId = String(row.business_id)
      deliveryOriginByBusinessId.set(
        businessId,
        row.wa_enabled ? 'client_whatsapp' : 'klieen_official',
      )
      const instanceName =
        row.instance_name != null && String(row.instance_name).trim() !== ''
          ? String(row.instance_name).trim()
          : null
      clientInstanceByBusinessId.set(businessId, instanceName)
      const digits =
        row.connected_whatsapp_digits != null && String(row.connected_whatsapp_digits).trim() !== ''
          ? String(row.connected_whatsapp_digits).trim()
          : null
      connectedDigitsByBusinessId.set(businessId, digits)
    }
  }

  const messagingProviderLabel = formatMessagingProviderLabel(await resolveMessagingProviderId())
  const officialInstanceName = (await getOfficialEvolutionConfig())?.instanceName?.trim() || null
  const officialConnectedDigits = await getOfficialConnectedWhatsAppDigits()

  const ownerUserIds = rows
    .map((row) => embedBusinessRow(row.businesses).userId)
    .filter((id): id is string => Boolean(id))
  const ownerEmailsByUserId = await resolveAuthEmailsByUserId(supabase, ownerUserIds)

  const logs: BookingNativeNotificationLogView[] = rows.map((row) => {
    const business = embedBusinessRow(row.businesses)
    const booking = row.booking_request_id ? bookingRequestsById.get(row.booking_request_id) : undefined
    const professionalPhone =
      booking?.professional_id ? (professionalPhonesById.get(booking.professional_id) ?? null) : null
    const ownerEmail = business.userId ? (ownerEmailsByUserId.get(business.userId) ?? null) : null
    const deliveryOrigin =
      deliveryOriginByBusinessId.get(row.business_id) ?? 'klieen_official'
    const senderInstanceName =
      deliveryOrigin === 'client_whatsapp'
        ? (clientInstanceByBusinessId.get(row.business_id) ?? null)
        : officialInstanceName
    const senderPhoneDisplay = resolveSenderPhoneDisplay({
      deliveryOrigin,
      integrationConnectedDigits: connectedDigitsByBusinessId.get(row.business_id) ?? null,
      officialConnectedDigits,
    })

    return {
      id: row.id,
      created_at: row.created_at,
      business_id: row.business_id,
      business_name: business.name,
      business_slug: business.slug,
      business_email: business.email,
      business_owner_email: ownerEmail,
      business_user_id: business.userId,
      business_phone: business.phone,
      business_whatsapp: business.whatsapp,
      booking_request_id: row.booking_request_id,
      patient_name: booking?.patient_name ?? null,
      patient_phone: booking?.patient_phone ?? null,
      professional_name: booking?.professional_name ?? null,
      professional_phone: professionalPhone,
      current_delivery_origin: deliveryOrigin,
      messaging_provider_label: messagingProviderLabel,
      sender_instance_name: senderInstanceName,
      sender_phone_display: senderPhoneDisplay,
      webhook_event: row.webhook_event,
      audience: row.audience,
      status: row.status,
      error_message: row.error_message,
      recipient_sent: row.recipient_sent,
      delivery_note: row.delivery_note,
      message_body: row.message_body,
    }
  })

  return { logs, total: count ?? 0 }
}

export async function adminDeleteAllBookingNativeNotificationLogs(): Promise<BookingNativeNotificationLogsDeleteResult> {
  const { userId } = await requireAdmin('full_access')
  const supabase = createAdminClient()

  const { count, error: countError } = await supabase
    .from('booking_native_notification_logs')
    .select('id', { count: 'exact', head: true })

  if (countError) {
    return { error: 'Não foi possível contar os logs antes da exclusão.' }
  }

  const { error } = await supabase
    .from('booking_native_notification_logs')
    .delete()
    .not('id', 'is', null)

  if (error) {
    return { error: 'Não foi possível apagar todos os logs.' }
  }

  await logAdminAction({
    adminUserId: userId,
    action: 'delete_all_booking_native_notification_logs',
    resourceType: 'booking_native_notification_logs',
    details: { deleted: count ?? 0 },
  })

  revalidatePath('/admin/integracao/whatsapp/logs')
  return {
    success: true,
    deleted: count ?? 0,
    message: `${count ?? 0} log(s) apagado(s) com sucesso.`,
  }
}

export async function adminDeleteBusinessBookingNativeNotificationLogs(
  businessId: string,
): Promise<BookingNativeNotificationLogsDeleteResult> {
  const { userId } = await requireAdmin('full_access')
  const supabase = createAdminClient()

  const trimmedBusinessId = String(businessId ?? '').trim()
  if (!trimmedBusinessId) {
    return { error: 'Conta/clínica inválida para exclusão.' }
  }

  const { data: business, error: businessError } = await supabase
    .from('businesses')
    .select('id, name')
    .eq('id', trimmedBusinessId)
    .maybeSingle()

  if (businessError || !business) {
    return { error: 'Não foi possível localizar a conta/clínica informada.' }
  }

  const { count, error: countError } = await supabase
    .from('booking_native_notification_logs')
    .select('id', { count: 'exact', head: true })
    .eq('business_id', trimmedBusinessId)

  if (countError) {
    return { error: 'Não foi possível contar os logs desta conta antes da exclusão.' }
  }

  const { error } = await supabase
    .from('booking_native_notification_logs')
    .delete()
    .eq('business_id', trimmedBusinessId)

  if (error) {
    return { error: 'Não foi possível apagar os logs desta conta.' }
  }

  await logAdminAction({
    adminUserId: userId,
    action: 'delete_business_booking_native_notification_logs',
    resourceType: 'booking_native_notification_logs',
    resourceId: trimmedBusinessId,
    details: {
      deleted: count ?? 0,
      business_name: business.name ?? null,
    },
  })

  revalidatePath('/admin/integracao/whatsapp/logs')
  return {
    success: true,
    deleted: count ?? 0,
    message: `${count ?? 0} log(s) da clínica "${business.name ?? '—'}" apagado(s) com sucesso.`,
  }
}

// ─── Cron debug (full_access only) ──────────────────────────────────────────

export async function adminRunMarkLateSchedulesCron(): Promise<CronDebugResult> {
  const { userId } = await requireAdmin('full_access')
  const supabase = createAdminClient()

  const { data, error } = await supabase.rpc('mark_late_schedules')
  if (error) return { error: `Failed to run cron test: ${error.message}` }

  const updated = Number(data ?? 0)

  await logAdminAction({
    adminUserId: userId,
    action: 'run_mark_late_schedules_cron',
    resourceType: 'system',
    details: { updated },
  })

  revalidatePath('/admin/cron-debug')
  revalidatePath('/admin/bookings')
  return { success: true, updated }
}

export type AdvanceReminderCronDebugResult =
  | { error: string }
  | { success: true; sent_24h: number; sent_near: number; skipped: number; errors: number }

export async function adminRunSendAdvanceRemindersCron(): Promise<AdvanceReminderCronDebugResult> {
  const { userId } = await requireAdmin('full_access')
  const { runSendAdvanceRemindersCron } = await import('@/lib/notifications/advance-reminder-cron')
  const result = await runSendAdvanceRemindersCron()

  await logAdminAction({
    adminUserId: userId,
    action: 'run_send_advance_reminders_cron',
    resourceType: 'system',
    details: result,
  })

  revalidatePath('/admin/cron-debug')
  return { success: true, ...result }
}

export type ReturnReminderCronDebugResult =
  | { error: string }
  | { success: true; sent: number; marked_due: number; skipped: number; errors: number }

export async function adminRunSendReturnRemindersCron(): Promise<ReturnReminderCronDebugResult> {
  const { userId } = await requireAdmin('full_access')
  const { runSendReturnRemindersCron } = await import('@/lib/notifications/return-reminder-cron')
  const result = await runSendReturnRemindersCron()

  await logAdminAction({
    adminUserId: userId,
    action: 'run_send_return_reminders_cron',
    resourceType: 'system',
    details: result,
  })

  revalidatePath('/admin/cron-debug')
  return { success: true, ...result }
}

export type AgendaPreviewCronDebugResult =
  | { error: string }
  | { success: true; sent: number; skipped: number; errors: number }

export type VerificationDocumentPurgeCronDebugResult =
  | { error: string }
  | {
      success: true
      scanned: number
      deleted: number
      storage_errors: number
      db_errors: number
    }

export async function adminRunPurgeVerificationDocumentsCron(): Promise<VerificationDocumentPurgeCronDebugResult> {
  const { userId } = await requireAdmin('full_access')
  const { runPurgeVerificationDocumentsCron } = await import(
    '@/lib/business/verification-document-cleanup'
  )
  try {
    const result = await runPurgeVerificationDocumentsCron()
    await logAdminAction({
      adminUserId: userId,
      action: 'run_purge_verification_documents_cron',
      resourceType: 'system',
      details: result,
    })
    revalidatePath('/admin/cron-debug')
    revalidatePath('/admin/contas')
    revalidatePath('/admin/businesses')
    return { success: true, ...result }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Falha ao executar purge.'
    return { error: message }
  }
}

export async function adminRunSendProfessionalAgendaPreviewCron(): Promise<AgendaPreviewCronDebugResult> {
  const { userId } = await requireAdmin('full_access')
  const { runSendProfessionalAgendaPreviewCron } = await import('@/lib/notifications/agenda-preview-cron')
  const result = await runSendProfessionalAgendaPreviewCron({ ignoreTimeWindow: true })

  await logAdminAction({
    adminUserId: userId,
    action: 'run_send_professional_agenda_preview_cron',
    resourceType: 'system',
    details: result,
  })

  revalidatePath('/admin/cron-debug')
  return { success: true, ...result }
}

export type ExpireAsaasPendingCheckoutsCronDebugResult =
  | { error: string }
  | { success: true; scanned: number; expired: number; errors: number }

export async function adminRunExpireAsaasPendingCheckoutsCron(): Promise<ExpireAsaasPendingCheckoutsCronDebugResult> {
  const { userId } = await requireAdmin('full_access')
  const { runExpireAsaasPendingCheckoutsCron } = await import('@/lib/billing/asaas/payment-expiry')
  try {
    const result = await runExpireAsaasPendingCheckoutsCron()
    await logAdminAction({
      adminUserId: userId,
      action: 'run_expire_asaas_pending_checkouts_cron',
      resourceType: 'system',
      details: result,
    })
    revalidatePath('/admin/cron-debug')
    revalidatePath('/settings/plano')
    return { success: true, ...result }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Falha ao expirar checkouts Asaas.'
    return { error: message }
  }
}

export type EvolutionHealthStatusResult =
  | { error: string }
  | {
      success: true
      liveAvailable: boolean
      configured: boolean
      baseUrl: string | null
      channels: { discord: boolean; telegram: boolean }
      monitor: import('@/lib/monitoring/evolution-health-state').EvolutionHealthMonitorState
    }

export async function getAdminEvolutionHealthStatus(): Promise<EvolutionHealthStatusResult> {
  await requireAdmin('full_access')

  const { getManagedEvolutionConfig } = await import(
    '@/lib/messaging/providers/evolution/config-managed'
  )
  const { pingManagedEvolutionServer } = await import(
    '@/lib/messaging/providers/evolution/instances'
  )
  const { loadEvolutionHealthMonitorState } = await import(
    '@/lib/monitoring/evolution-health-state'
  )
  const { getOpsAlertChannelConfig } = await import('@/lib/notifications/ops-alert-channels')

  const managed = await getManagedEvolutionConfig()
  const monitor = await loadEvolutionHealthMonitorState()
  const channels = getOpsAlertChannelConfig()

  if (!managed) {
    return {
      success: true,
      liveAvailable: false,
      configured: false,
      baseUrl: null,
      channels,
      monitor,
    }
  }

  const liveAvailable = await pingManagedEvolutionServer(managed)
  return {
    success: true,
    liveAvailable,
    configured: true,
    baseUrl: managed.baseUrl,
    channels,
    monitor,
  }
}

export type EvolutionHealthCronDebugResult =
  | { error: string }
  | {
      success: true
      skipped: boolean
      reason?: string
      available: boolean
      alerted: boolean
      alert_kind?: 'down' | 'reminder' | 'recovery'
    }

export async function adminRunEvolutionHealthCron(): Promise<EvolutionHealthCronDebugResult> {
  const { userId } = await requireAdmin('full_access')
  const { runEvolutionHealthCron } = await import('@/lib/monitoring/evolution-health-cron')

  try {
    const result = await runEvolutionHealthCron()

    await logAdminAction({
      adminUserId: userId,
      action: 'run_evolution_health_cron',
      resourceType: 'system',
      details: {
        skipped: result.skipped,
        reason: result.reason,
        available: result.available,
        alerted: result.alerted,
        alert_kind: result.alert_kind,
      },
    })

    revalidatePath('/admin/cron-debug')
    revalidatePath('/admin/integracao/whatsapp/servidor')

    return {
      success: true,
      skipped: result.skipped,
      reason: result.reason,
      available: result.available,
      alerted: result.alerted,
      alert_kind: result.alert_kind,
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Falha ao executar monitor Evolution.'
    return { error: message }
  }
}

type OfficialWhatsAppStatus = {
  configured: boolean
  connected: boolean
  instanceName: string | null
  hasApiKey: boolean
  connectedWhatsappDisplay: string | null
}

type OfficialWhatsAppResult =
  | { error: string }
  | { success: true; message?: string; qrcodeBase64?: string; connected?: boolean; instanceName?: string }

async function getOfficialApiKeyFromEvolution(instanceName: string): Promise<string> {
  const managed = await getManagedEvolutionConfig()
  if (!managed) return ''
  const fetched = await evolutionFetchInstances(managed, instanceName)
  if (!fetched.ok || !fetched.data) return ''
  const rows = parseInstancesPayload(fetched.data)
  const found = rows.find((row) => instanceRowName(row) === instanceName)
  return found ? instanceRowApiKey(found) : ''
}

export async function getAdminOfficialWhatsAppStatus(): Promise<OfficialWhatsAppStatus> {
  await requireAdmin('full_access')
  const official = await getOfficialEvolutionConfig()
  const managed = await getManagedEvolutionConfig()
  if (!official || !managed) {
    return {
      configured: false,
      connected: false,
      instanceName: null,
      hasApiKey: false,
      connectedWhatsappDisplay: null,
    }
  }

  const st = await evolutionConnectionState(managed, official.instanceName)
  const connected = st.ok ? st.data.connected : false
  const apiKey = await getOfficialApiKeyFromEvolution(official.instanceName)

  let connectedDigits: string | null = null
  if (connected) {
    connectedDigits = await syncOfficialConnectedWhatsAppFromEvolution()
  } else {
    await setOfficialConnectedWhatsAppDigits(null)
  }

  return {
    configured: true,
    connected,
    instanceName: official.instanceName,
    hasApiKey: Boolean(apiKey),
    connectedWhatsappDisplay: formatConnectedWhatsAppDisplay(connectedDigits),
  }
}

export async function adminStartOfficialWhatsAppPairing(): Promise<OfficialWhatsAppResult> {
  const { userId } = await requireAdmin('full_access')
  const official = await getOfficialEvolutionConfig()
  const managed = await getManagedEvolutionConfig()
  if (!official || !managed) return { error: 'WhatsApp oficial não configurado. Configure o servidor Evolution no painel admin.' }

  const fetched = await evolutionFetchInstances(managed, official.instanceName)
  const rows = fetched.ok && fetched.data ? parseInstancesPayload(fetched.data) : []
  const exists = rows.some((row) => instanceRowName(row) === official.instanceName)

  if (!exists) {
    const created = await evolutionCreateInstance(managed, official.instanceName)
    if (!created.ok) return { error: created.clientMessage }
    const directQr = extractQrBase64FromConnectPayload(created.data.raw)
    await logAdminAction({
      adminUserId: userId,
      action: 'admin_official_whatsapp_create_instance',
      resourceType: 'official_whatsapp',
      details: { instanceName: official.instanceName },
    })
    if (directQr) {
      return { success: true, qrcodeBase64: directQr, connected: false, instanceName: official.instanceName }
    }
  }

  const st = await evolutionConnectionState(managed, official.instanceName)
  if (st.ok && st.data.connected) {
    await syncOfficialConnectedWhatsAppFromEvolution()
    return { success: true, connected: true, instanceName: official.instanceName }
  }

  const conn = await evolutionConnectInstance(managed, official.instanceName)
  if (!conn.ok) return { error: conn.clientMessage }
  return { success: true, qrcodeBase64: conn.data.qrBase64, connected: false, instanceName: official.instanceName }
}

export async function adminRefreshOfficialWhatsAppQr(): Promise<OfficialWhatsAppResult> {
  await requireAdmin('full_access')
  const official = await getOfficialEvolutionConfig()
  const managed = await getManagedEvolutionConfig()
  if (!official || !managed) return { error: 'WhatsApp oficial não configurado. Configure o servidor Evolution no painel admin.' }
  const conn = await evolutionConnectInstance(managed, official.instanceName)
  if (!conn.ok) return { error: conn.clientMessage }
  return { success: true, qrcodeBase64: conn.data.qrBase64, connected: false, instanceName: official.instanceName }
}

export async function adminDisconnectOfficialWhatsApp(): Promise<OfficialWhatsAppResult> {
  const { userId } = await requireAdmin('full_access')
  const official = await getOfficialEvolutionConfig()
  const managed = await getManagedEvolutionConfig()
  if (!official || !managed) return { error: 'WhatsApp oficial não configurado. Configure o servidor Evolution no painel admin.' }
  const del = await evolutionDeleteInstance(managed, official.instanceName)
  if (!del.ok) return { error: del.clientMessage }

  await setOfficialConnectedWhatsAppDigits(null)

  await logAdminAction({
    adminUserId: userId,
    action: 'admin_official_whatsapp_delete_instance',
    resourceType: 'official_whatsapp',
    details: { instanceName: official.instanceName },
  })
  return { success: true, message: 'Instância oficial removida.' }
}

export async function adminSendOfficialWhatsAppTest(rawPhone: string): Promise<OfficialWhatsAppResult> {
  await requireAdmin('full_access')
  const official = await getOfficialEvolutionConfig()
  if (!official) return { error: 'WhatsApp oficial não configurado. Configure o servidor Evolution no painel admin.' }
  let to = String(rawPhone ?? '').replace(/\D/g, '')
  if (!to) return { error: 'Informe um número para teste.' }
  if (!to.startsWith('55')) to = `55${to}`
  if (to.length < 12) return { error: 'Número inválido. Informe DDD + número (o 55 é aplicado automaticamente).' }
  const apiKey = await getOfficialApiKeyFromEvolution(official.instanceName)
  if (!apiKey) return { error: 'Não foi possível obter a chave da instância oficial.' }

  const sent = await sendWhatsAppText(
    {
      serverUrl: official.baseUrl,
      instanceName: official.instanceName,
      apiKey,
    },
    to,
    '✅ Teste oficial KLIEEN: envio a partir da instância central.',
  )
  const meta = buildDeliveryNote(sent)
  if ('error' in sent) return { error: meta.errorMessage ?? sent.error }

  let message = 'Mensagem de teste enviada pela instância oficial.'
  if (meta.deliveryNote) message = `${message} ${meta.deliveryNote}`
  return { success: true, message }
}
