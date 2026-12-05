'use server'

import { createAdminClient } from '@/lib/db-client/admin'
import { requireAdmin, logAdminAction } from '@/lib/admin-auth'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/db-client/server'
import {
  CHANGELOG_ITEM_TYPES,
  type ChangelogItem,
  type ChangelogItemType,
  type ChangelogReleaseFormData,
  type ProductChangelogRelease,
} from '@/lib/changelog/types'

const INTERNAL_HREF_RE = /^\/[a-zA-Z0-9/_\-?=&%.]*$/

// ─── Public reads ─────────────────────────────────────────────────────────────

export async function getPublishedReleases(): Promise<ProductChangelogRelease[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('product_changelog_releases')
    .select('*')
    .eq('is_published', true)
    .order('published_at', { ascending: false, nullsFirst: false })

  if (error) return []
  return normalizeReleases(data)
}

export async function getLatestPublishedRelease(): Promise<ProductChangelogRelease | null> {
  const releases = await getPublishedReleases()
  return releases[0] ?? null
}

export async function hasUnreadChangelog(userId: string): Promise<boolean> {
  const supabase = await createClient()

  const [{ data: profile }, { data: latest }] = await Promise.all([
    supabase
      .from('user_profiles')
      .select('changelog_last_seen_at')
      .eq('user_id', userId)
      .maybeSingle(),
    supabase
      .from('product_changelog_releases')
      .select('published_at')
      .eq('is_published', true)
      .order('published_at', { ascending: false, nullsFirst: false })
      .limit(1)
      .maybeSingle(),
  ])

  if (!latest?.published_at) return false
  if (!profile?.changelog_last_seen_at) return true

  return new Date(latest.published_at).getTime() > new Date(profile.changelog_last_seen_at).getTime()
}

export async function markChangelogSeen(): Promise<{ error: string } | { success: true }> {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return { error: 'Não autenticado.' }

  const { error } = await supabase
    .from('user_profiles')
    .update({ changelog_last_seen_at: new Date().toISOString() })
    .eq('user_id', user.id)

  if (error) return { error: 'Erro ao registrar visualização.' }

  revalidatePath('/p/dashboard')
  return { success: true }
}

// ─── Admin reads ──────────────────────────────────────────────────────────────

export async function getAdminReleases(
  page = 1,
  search = '',
): Promise<{ items: ProductChangelogRelease[]; total: number }> {
  await requireAdmin()
  const supabase = createAdminClient()
  const PAGE_SIZE = 20
  const from = (page - 1) * PAGE_SIZE
  const to = from + PAGE_SIZE - 1

  let query = supabase
    .from('product_changelog_releases')
    .select('*', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(from, to)

  if (search.trim()) {
    const q = search.trim()
    query = query.or(`title.ilike.%${q}%,version_label.ilike.%${q}%,tagline.ilike.%${q}%`)
  }

  const { data, count, error } = await query
  if (error) return { items: [], total: 0 }
  return { items: normalizeReleases(data), total: count ?? 0 }
}

export async function getAdminReleaseById(id: string): Promise<ProductChangelogRelease | null> {
  await requireAdmin()
  const supabase = createAdminClient()
  const { data, error } = await supabase
    .from('product_changelog_releases')
    .select('*')
    .eq('id', id)
    .single()

  if (error || !data) return null
  return normalizeRelease(data)
}

// ─── Admin writes ─────────────────────────────────────────────────────────────

export async function createRelease(
  _prev: { error: string } | { success: true } | undefined,
  formData: FormData,
): Promise<{ error: string } | { success: true; id: string }> {
  const admin = await requireAdmin()
  const supabase = createAdminClient()

  const payloadResult = extractFormPayload(formData)
  if ('error' in payloadResult) return payloadResult

  const payload = payloadResult.payload
  const insertRow = {
    ...payload,
    created_by: admin.userId,
    published_at: payload.is_published ? new Date().toISOString() : null,
  }

  const { data, error } = await supabase
    .from('product_changelog_releases')
    .insert(insertRow)
    .select('id')
    .single()

  if (error) return { error: 'Erro ao criar release.' }

  await logAdminAction({
    adminUserId: admin.userId,
    action: 'create_changelog_release',
    resourceType: 'product_changelog_release',
    resourceId: data.id,
    details: { title: payload.title },
  })

  revalidateChangelogPaths()
  return { success: true, id: data.id }
}

export async function updateRelease(
  _prev: { error: string } | { success: true } | undefined,
  formData: FormData,
): Promise<{ error: string } | { success: true }> {
  const admin = await requireAdmin()
  const supabase = createAdminClient()

  const id = formData.get('id') as string
  if (!id) return { error: 'ID inválido.' }

  const payloadResult = extractFormPayload(formData)
  if ('error' in payloadResult) return payloadResult

  const payload = payloadResult.payload

  const { data: existing } = await supabase
    .from('product_changelog_releases')
    .select('is_published, published_at')
    .eq('id', id)
    .single()

  let published_at = existing?.published_at ?? null
  if (payload.is_published && !existing?.published_at) {
    published_at = new Date().toISOString()
  }
  if (!payload.is_published) {
    published_at = null
  }

  const { error } = await supabase
    .from('product_changelog_releases')
    .update({ ...payload, published_at })
    .eq('id', id)

  if (error) return { error: 'Erro ao atualizar release.' }

  await logAdminAction({
    adminUserId: admin.userId,
    action: 'update_changelog_release',
    resourceType: 'product_changelog_release',
    resourceId: id,
    details: { title: payload.title },
  })

  revalidateChangelogPaths()
  revalidatePath(`/admin/changelog/${id}/edit`)
  return { success: true }
}

export async function deleteRelease(id: string): Promise<{ error: string } | { success: true }> {
  const admin = await requireAdmin()
  const supabase = createAdminClient()

  const { error } = await supabase.from('product_changelog_releases').delete().eq('id', id)
  if (error) return { error: 'Erro ao deletar release.' }

  await logAdminAction({
    adminUserId: admin.userId,
    action: 'delete_changelog_release',
    resourceType: 'product_changelog_release',
    resourceId: id,
    details: {},
  })

  revalidateChangelogPaths()
  return { success: true }
}

export async function togglePublishRelease(
  id: string,
  is_published: boolean,
): Promise<{ error: string } | { success: true }> {
  const admin = await requireAdmin()
  const supabase = createAdminClient()

  const updateRow: { is_published: boolean; published_at: string | null } = {
    is_published,
    published_at: is_published ? new Date().toISOString() : null,
  }

  if (is_published) {
    const { data: existing } = await supabase
      .from('product_changelog_releases')
      .select('published_at')
      .eq('id', id)
      .single()
    if (existing?.published_at) {
      updateRow.published_at = existing.published_at
    }
  }

  const { error } = await supabase
    .from('product_changelog_releases')
    .update(updateRow)
    .eq('id', id)

  if (error) return { error: 'Erro ao atualizar publicação.' }

  await logAdminAction({
    adminUserId: admin.userId,
    action: is_published ? 'publish_changelog_release' : 'unpublish_changelog_release',
    resourceType: 'product_changelog_release',
    resourceId: id,
    details: {},
  })

  revalidateChangelogPaths()
  return { success: true }
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function revalidateChangelogPaths() {
  revalidatePath('/p/dashboard/novidades')
  revalidatePath('/p/dashboard/help')
  revalidatePath('/admin/changelog')
}

function normalizeReleases(rows: unknown): ProductChangelogRelease[] {
  if (!Array.isArray(rows)) return []
  return rows.map((row) => normalizeRelease(row))
}

function normalizeRelease(row: unknown): ProductChangelogRelease {
  const r = row as Record<string, unknown>
  return {
    id: String(r.id),
    version_label: String(r.version_label ?? ''),
    title: String(r.title ?? ''),
    tagline: String(r.tagline ?? ''),
    intro_markdown: String(r.intro_markdown ?? ''),
    items: parseItemsJson(r.items),
    is_published: Boolean(r.is_published),
    published_at: r.published_at ? String(r.published_at) : null,
    created_by: r.created_by ? String(r.created_by) : null,
    created_at: String(r.created_at),
    updated_at: String(r.updated_at),
  }
}

function parseItemsJson(raw: unknown): ChangelogItem[] {
  if (!Array.isArray(raw)) return []
  const items: ChangelogItem[] = []
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object') continue
    const e = entry as Record<string, unknown>
    const type = e.type as ChangelogItemType
    if (!CHANGELOG_ITEM_TYPES.includes(type)) continue
    const title = String(e.title ?? '').trim()
    if (!title) continue
    const item: ChangelogItem = { type, title }
    const description = String(e.description ?? '').trim()
    if (description) item.description = description
    const href = String(e.href ?? '').trim()
    if (href && INTERNAL_HREF_RE.test(href)) item.href = href
    items.push(item)
  }
  return items
}

function extractFormPayload(
  formData: FormData,
): { error: string } | { payload: ChangelogReleaseFormData } {
  const version_label = (formData.get('version_label') as string ?? '').trim()
  const title = (formData.get('title') as string ?? '').trim()
  const tagline = (formData.get('tagline') as string ?? '').trim()
  const intro_markdown = (formData.get('intro_markdown') as string ?? '').trim()
  const is_published = formData.get('is_published') === 'true'

  if (!title) return { error: 'Título é obrigatório.' }

  const itemsRaw = formData.get('items_json') as string
  let items: ChangelogItem[] = []
  try {
    const parsed = JSON.parse(itemsRaw || '[]')
    items = parseItemsJson(parsed)
  } catch {
    return { error: 'Lista de novidades inválida.' }
  }

  if (items.length === 0) return { error: 'Adicione pelo menos uma novidade.' }

  for (const item of items) {
    if (item.href && !INTERNAL_HREF_RE.test(item.href)) {
      return { error: 'Links devem ser caminhos internos (ex.: /p/dashboard/agenda).' }
    }
  }

  return {
    payload: {
      version_label,
      title,
      tagline,
      intro_markdown,
      items,
      is_published,
    },
  }
}
