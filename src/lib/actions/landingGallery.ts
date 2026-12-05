'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/db-client/server'
import { getUserBusiness } from '@/lib/actions/business'
import {
  LANDING_GALLERY_MAX_ITEMS,
  type LandingGalleryItem,
} from '@/lib/landing-types'
import { validateLandingImageUrl } from '@/lib/safeMediaUrl'
import { requireLandingWrite } from '@/lib/actions/landingPage'
import { BUSINESS_ASSETS_BUCKET, removeMediaUrlsBestEffort } from '@/lib/storage/media-cleanup'

const TABLE = 'business_landing_gallery'
const GENERIC_ERROR = 'Não foi possível concluir a operação. Tente novamente.'

type AuthCtx =
  | { ok: false; error: string }
  | {
      ok: true
      supabase: Awaited<ReturnType<typeof createClient>>
      user: { id: string }
      business: { id: string; slug: string }
    }

async function requireOwnedBusiness(): Promise<AuthCtx> {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { ok: false, error: 'Sessão expirada.' }

  const business = await getUserBusiness()
  if (!business) return { ok: false, error: 'Negócio não encontrado.' }

  return { ok: true, supabase, user, business: { id: business.id, slug: business.slug } }
}


export async function listLandingGallery(): Promise<
  { error: string } | { items: LandingGalleryItem[] }
> {
  const ctx = await requireOwnedBusiness()
  if (!ctx.ok) return { error: ctx.error }

  const { data, error } = await ctx.supabase
    .from(TABLE)
    .select('*')
    .eq('business_id', ctx.business.id)
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: true })

  if (error) return { error: GENERIC_ERROR }
  return { items: (data ?? []) as LandingGalleryItem[] }
}


export async function addLandingGalleryImage(input: {
  imageUrl: string
  altText?: string | null
  label?: string | null
}): Promise<{ error?: string; item?: LandingGalleryItem }> {
  const ctx = await requireOwnedBusiness()
  if (!ctx.ok) return { error: ctx.error }

  const landingGate = await requireLandingWrite(ctx.business.id)
  if (landingGate?.error) return { error: landingGate.error }

  if (!input.imageUrl || typeof input.imageUrl !== 'string') {
    return { error: 'URL da imagem inválida.' }
  }

  const urlCheck = validateLandingImageUrl(input.imageUrl)
  if (!urlCheck.ok) return { error: urlCheck.error }

  const { count, error: countError } = await ctx.supabase
    .from(TABLE)
    .select('*', { count: 'exact', head: true })
    .eq('business_id', ctx.business.id)

  if (countError) return { error: GENERIC_ERROR }
  if ((count ?? 0) >= LANDING_GALLERY_MAX_ITEMS) {
    return { error: `A galeria aceita no máximo ${LANDING_GALLERY_MAX_ITEMS} imagens.` }
  }

  // Compute next sort_order
  const { data: maxRow } = await ctx.supabase
    .from(TABLE)
    .select('sort_order')
    .eq('business_id', ctx.business.id)
    .order('sort_order', { ascending: false })
    .limit(1)
    .maybeSingle()

  const nextOrder = ((maxRow as { sort_order?: number } | null)?.sort_order ?? -1) + 1

  const { data, error } = await ctx.supabase
    .from(TABLE)
    .insert({
      business_id: ctx.business.id,
      image_url: urlCheck.url,
      alt_text: input.altText?.toString().trim().slice(0, 200) || null,
      label: input.label?.toString().trim().slice(0, 100) || null,
      sort_order: nextOrder,
    })
    .select('*')
    .single()

  if (error || !data) return { error: GENERIC_ERROR }

  revalidatePath('/b/dashboard/profile')
  revalidatePath('/b/dashboard/config/publicpage/landing/galeria')
  revalidatePath(`/${ctx.business.slug}`)
  return { item: data as LandingGalleryItem }
}


export async function updateLandingGalleryImage(input: {
  id: string
  altText?: string | null
  label?: string | null
}): Promise<{ error?: string; success?: boolean }> {
  const ctx = await requireOwnedBusiness()
  if (!ctx.ok) return { error: ctx.error }

  const landingGate = await requireLandingWrite(ctx.business.id)
  if (landingGate?.error) return { error: landingGate.error }

  const patch: Record<string, string | null> = {}
  if (input.altText !== undefined) {
    patch.alt_text = input.altText?.toString().trim().slice(0, 200) || null
  }
  if (input.label !== undefined) {
    const label = input.label?.toString().trim().slice(0, 100) || null
    patch.label = label
    // Alt da galeria = legenda (um único texto para overlay e acessibilidade).
    patch.alt_text = label
  }

  if (Object.keys(patch).length === 0) return { success: true }

  const { error } = await ctx.supabase
    .from(TABLE)
    .update(patch)
    .eq('id', input.id)
    .eq('business_id', ctx.business.id)

  if (error) return { error: GENERIC_ERROR }

  revalidatePath('/b/dashboard/profile')
  revalidatePath('/b/dashboard/config/publicpage/landing/galeria')
  revalidatePath(`/${ctx.business.slug}`)
  return { success: true }
}


export async function deleteLandingGalleryImage(
  id: string,
): Promise<{ error?: string; success?: boolean }> {
  const ctx = await requireOwnedBusiness()
  if (!ctx.ok) return { error: ctx.error }

  const landingGate = await requireLandingWrite(ctx.business.id)
  if (landingGate?.error) return { error: landingGate.error }

  const { data: row } = await ctx.supabase
    .from(TABLE)
    .select('image_url')
    .eq('id', id)
    .eq('business_id', ctx.business.id)
    .maybeSingle()

  const { error } = await ctx.supabase
    .from(TABLE)
    .delete()
    .eq('id', id)
    .eq('business_id', ctx.business.id)

  if (error) return { error: GENERIC_ERROR }

  removeMediaUrlsBestEffort(BUSINESS_ASSETS_BUCKET, [
    (row as { image_url?: string | null } | null)?.image_url,
  ])

  revalidatePath('/b/dashboard/profile')
  revalidatePath('/b/dashboard/config/publicpage/landing/galeria')
  revalidatePath(`/${ctx.business.slug}`)
  return { success: true }
}


export async function reorderLandingGallery(
  orderedIds: string[],
): Promise<{ error?: string; success?: boolean }> {
  const ctx = await requireOwnedBusiness()
  if (!ctx.ok) return { error: ctx.error }

  const landingGate = await requireLandingWrite(ctx.business.id)
  if (landingGate?.error) return { error: landingGate.error }

  if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
    return { success: true }
  }

  // Update each row sequentially under the owner scope. The number of items
  // is small (gallery rarely > 20 photos), so loop overhead is acceptable.
  for (let i = 0; i < orderedIds.length; i++) {
    const { error } = await ctx.supabase
      .from(TABLE)
      .update({ sort_order: i })
      .eq('id', orderedIds[i])
      .eq('business_id', ctx.business.id)

    if (error) return { error: GENERIC_ERROR }
  }

  revalidatePath('/b/dashboard/profile')
  revalidatePath('/b/dashboard/config/publicpage/landing/galeria')
  revalidatePath(`/${ctx.business.slug}`)
  return { success: true }
}

