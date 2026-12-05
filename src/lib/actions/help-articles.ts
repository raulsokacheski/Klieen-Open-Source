'use server'

import { createAdminClient } from '@/lib/db-client/admin'
import { requireAdmin, logAdminAction } from '@/lib/admin-auth'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/db-client/server'

// ─── Types ────────────────────────────────────────────────────────────────────

export interface HelpArticle {
  id: string
  slug: string
  title: string
  excerpt: string | null
  content: string
  category: string
  is_published: boolean
  created_by: string | null
  created_at: string
  updated_at: string
}

export interface HelpArticleFormData {
  slug: string
  title: string
  excerpt: string
  content: string
  category: string
  is_published: boolean
}

// ─── Public reads (anon-safe, RLS filters published only) ─────────────────────

export async function getPublishedArticles(): Promise<HelpArticle[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('help_articles')
    .select('*')
    .eq('is_published', true)
    .order('created_at', { ascending: false })

  if (error) return []
  return data as HelpArticle[]
}

export async function getPublishedArticleBySlug(slug: string): Promise<HelpArticle | null> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('help_articles')
    .select('*')
    .eq('slug', slug)
    .eq('is_published', true)
    .single()

  if (error || !data) return null
  return data as HelpArticle
}

// ─── Admin reads (service-role, all articles) ─────────────────────────────────

export async function getAdminArticles(
  page = 1,
  search = '',
): Promise<{ items: HelpArticle[]; total: number }> {
  await requireAdmin()
  const supabase = createAdminClient()
  const PAGE_SIZE = 20
  const from = (page - 1) * PAGE_SIZE
  const to = from + PAGE_SIZE - 1

  let query = supabase
    .from('help_articles')
    .select('*', { count: 'exact' })
    .order('created_at', { ascending: false })
    .range(from, to)

  if (search) {
    query = query.or(`title.ilike.%${search}%,category.ilike.%${search}%`)
  }

  const { data, count, error } = await query
  if (error) return { items: [], total: 0 }
  return { items: (data ?? []) as HelpArticle[], total: count ?? 0 }
}

export async function getAdminArticleById(id: string): Promise<HelpArticle | null> {
  await requireAdmin()
  const supabase = createAdminClient()
  const { data, error } = await supabase
    .from('help_articles')
    .select('*')
    .eq('id', id)
    .single()

  if (error || !data) return null
  return data as HelpArticle
}

export async function getArticleCategories(): Promise<string[]> {
  const supabase = createAdminClient()
  const { data } = await supabase
    .from('help_articles')
    .select('category')
    .eq('is_published', true)

  if (!data) return []
  const unique = [...new Set(data.map((r) => r.category as string))]
  return unique.sort()
}

// ─── Admin writes ──────────────────────────────────────────────────────────────

export async function createArticle(
  _prev: { error: string } | { success: true } | undefined,
  formData: FormData,
): Promise<{ error: string } | { success: true; id: string }> {
  const admin = await requireAdmin()
  const supabase = createAdminClient()

  const payload = extractFormPayload(formData)
  if (!payload.title) return { error: 'Título é obrigatório.' }
  if (!payload.slug)  return { error: 'Slug é obrigatório.' }
  if (!payload.content) return { error: 'Conteúdo é obrigatório.' }

  const { data, error } = await supabase
    .from('help_articles')
    .insert({ ...payload, created_by: admin.userId })
    .select('id')
    .single()

  if (error) {
    if (error.code === '23505') return { error: 'Esse slug já está em uso.' }
    return { error: 'Erro ao criar artigo.' }
  }

  await logAdminAction({
    adminUserId: admin.userId,
    action: 'create_help_article',
    resourceType: 'help_article',
    resourceId: data.id,
    details: { title: payload.title },
  })

  revalidatePath('/ajuda')
  revalidatePath('/admin/help-articles')
  return { success: true, id: data.id }
}

export async function updateArticle(
  _prev: { error: string } | { success: true } | undefined,
  formData: FormData,
): Promise<{ error: string } | { success: true }> {
  const admin = await requireAdmin()
  const supabase = createAdminClient()

  const id = formData.get('id') as string
  if (!id) return { error: 'ID inválido.' }

  const payload = extractFormPayload(formData)
  if (!payload.title) return { error: 'Título é obrigatório.' }
  if (!payload.slug)  return { error: 'Slug é obrigatório.' }
  if (!payload.content) return { error: 'Conteúdo é obrigatório.' }

  const { error } = await supabase
    .from('help_articles')
    .update(payload)
    .eq('id', id)

  if (error) {
    if (error.code === '23505') return { error: 'Esse slug já está em uso.' }
    return { error: 'Erro ao atualizar artigo.' }
  }

  await logAdminAction({
    adminUserId: admin.userId,
    action: 'update_help_article',
    resourceType: 'help_article',
    resourceId: id,
    details: { title: payload.title },
  })

  revalidatePath('/ajuda')
  revalidatePath(`/ajuda/${payload.slug}`)
  revalidatePath('/admin/help-articles')
  revalidatePath(`/admin/help-articles/${id}/edit`)
  return { success: true }
}

export async function deleteArticle(id: string): Promise<{ error: string } | { success: true }> {
  const admin = await requireAdmin()
  const supabase = createAdminClient()

  const { error } = await supabase.from('help_articles').delete().eq('id', id)
  if (error) return { error: 'Erro ao deletar artigo.' }

  await logAdminAction({
    adminUserId: admin.userId,
    action: 'delete_help_article',
    resourceType: 'help_article',
    resourceId: id,
    details: {},
  })

  revalidatePath('/ajuda')
  revalidatePath('/admin/help-articles')
  return { success: true }
}

export async function togglePublishArticle(
  id: string,
  is_published: boolean,
): Promise<{ error: string } | { success: true }> {
  const admin = await requireAdmin()
  const supabase = createAdminClient()

  const { error } = await supabase
    .from('help_articles')
    .update({ is_published })
    .eq('id', id)

  if (error) return { error: 'Erro ao atualizar publicação.' }

  await logAdminAction({
    adminUserId: admin.userId,
    action: is_published ? 'publish_help_article' : 'unpublish_help_article',
    resourceType: 'help_article',
    resourceId: id,
    details: {},
  })

  revalidatePath('/ajuda')
  revalidatePath('/admin/help-articles')
  return { success: true }
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function extractFormPayload(formData: FormData): HelpArticleFormData {
  return {
    title:        (formData.get('title')        as string ?? '').trim(),
    slug:         (formData.get('slug')         as string ?? '').trim(),
    excerpt:      (formData.get('excerpt')      as string ?? '').trim(),
    content:      (formData.get('content')      as string ?? '').trim(),
    category:     (formData.get('category')     as string ?? 'Geral').trim(),
    is_published: formData.get('is_published') === 'true',
  }
}
