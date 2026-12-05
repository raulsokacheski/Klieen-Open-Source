'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/db-client/server'
import { getUserBusiness } from '@/lib/actions/business'
import {
  LANDING_VIDEO_SLOTS,
  type LandingVideoItem,
  type LandingVideoSlot,
} from '@/lib/landing-types'
import {
  isYoutubeVideoUrlString,
  validateLandingImageUrl,
  validateLandingVideoUrl,
} from '@/lib/safeMediaUrl'
import {
  normalizeLandingVideoFramePreset,
  type LandingVideoFramePreset,
} from '@/lib/videoFramePreset'
import { requireLandingWrite } from '@/lib/actions/landingPage'
import {
  BUSINESS_ASSETS_BUCKET,
  removeMediaUrlsBestEffort,
  removeReplacedMediaBestEffort,
} from '@/lib/storage/media-cleanup'

const TABLE = 'business_landing_videos'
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


export async function listLandingVideos(): Promise<
  { error: string } | { items: LandingVideoItem[] }
> {
  const ctx = await requireOwnedBusiness()
  if (!ctx.ok) return { error: ctx.error }

  const { data, error } = await ctx.supabase
    .from(TABLE)
    .select('*')
    .eq('business_id', ctx.business.id)
    .order('slot', { ascending: true })

  if (error) return { error: GENERIC_ERROR }

  const items = (data ?? []).map((row) => ({
    ...(row as LandingVideoItem),
    frame_preset: normalizeLandingVideoFramePreset(
      (row as { frame_preset?: string }).frame_preset,
    ),
  }))

  return { items }
}


export async function setLandingVideo(input: {
  slot: LandingVideoSlot
  videoUrl: string
  framePreset?: LandingVideoFramePreset
  /** Capa só para arquivo no armazenamento; YouTube ignora (null no banco). */
  posterUrl?: string | null
}): Promise<{ error?: string; item?: LandingVideoItem }> {
  const ctx = await requireOwnedBusiness()
  if (!ctx.ok) return { error: ctx.error }

  const landingGate = await requireLandingWrite(ctx.business.id)
  if (landingGate?.error) return { error: landingGate.error }

  if (!LANDING_VIDEO_SLOTS.includes(input.slot)) {
    return { error: 'Slot de vídeo inválido.' }
  }
  if (!input.videoUrl || typeof input.videoUrl !== 'string') {
    return { error: 'URL do vídeo inválida.' }
  }

  const urlCheck = validateLandingVideoUrl(input.videoUrl)
  if (!urlCheck.ok) return { error: urlCheck.error }

  const frame_preset = normalizeLandingVideoFramePreset(
    input.framePreset ?? '16:9',
  )

  let poster_url: string | null = null
  if (isYoutubeVideoUrlString(urlCheck.url)) {
    poster_url = null
  } else if (input.posterUrl != null && String(input.posterUrl).trim() !== '') {
    const posterCheck = validateLandingImageUrl(String(input.posterUrl).trim())
    if (!posterCheck.ok) return { error: posterCheck.error }
    poster_url = posterCheck.url
  }

  const slotOrder = LANDING_VIDEO_SLOTS.indexOf(input.slot)

  const { data: current } = await ctx.supabase
    .from(TABLE)
    .select('video_url, poster_url')
    .eq('business_id', ctx.business.id)
    .eq('slot', input.slot)
    .maybeSingle()

  const { data, error } = await ctx.supabase
    .from(TABLE)
    .upsert(
      {
        business_id: ctx.business.id,
        slot: input.slot,
        video_url: urlCheck.url,
        frame_preset,
        poster_url,
        sort_order: slotOrder,
      },
      { onConflict: 'business_id,slot' },
    )
    .select('*')
    .single()

  if (error || !data) return { error: GENERIC_ERROR }

  removeReplacedMediaBestEffort(BUSINESS_ASSETS_BUCKET, [
    { previous: (current as { video_url?: string | null } | null)?.video_url, next: urlCheck.url },
    { previous: (current as { poster_url?: string | null } | null)?.poster_url, next: poster_url },
  ])

  revalidatePath('/b/dashboard/profile')
  revalidatePath('/b/dashboard/config/publicpage/landing/videos')
  revalidatePath(`/${ctx.business.slug}`)
  return { item: data as LandingVideoItem }
}


export async function removeLandingVideo(
  slot: LandingVideoSlot,
): Promise<{ error?: string; success?: boolean }> {
  const ctx = await requireOwnedBusiness()
  if (!ctx.ok) return { error: ctx.error }

  const landingGate = await requireLandingWrite(ctx.business.id)
  if (landingGate?.error) return { error: landingGate.error }

  if (!LANDING_VIDEO_SLOTS.includes(slot)) {
    return { error: 'Slot de vídeo inválido.' }
  }

  const { data: current } = await ctx.supabase
    .from(TABLE)
    .select('video_url, poster_url')
    .eq('business_id', ctx.business.id)
    .eq('slot', slot)
    .maybeSingle()

  const { error } = await ctx.supabase
    .from(TABLE)
    .delete()
    .eq('business_id', ctx.business.id)
    .eq('slot', slot)

  if (error) return { error: GENERIC_ERROR }

  removeMediaUrlsBestEffort(BUSINESS_ASSETS_BUCKET, [
    (current as { video_url?: string | null } | null)?.video_url,
    (current as { poster_url?: string | null } | null)?.poster_url,
  ])

  revalidatePath('/b/dashboard/profile')
  revalidatePath('/b/dashboard/config/publicpage/landing/videos')
  revalidatePath(`/${ctx.business.slug}`)
  return { success: true }
}

export async function setLandingVideoFrame(input: {
  slot: LandingVideoSlot
  framePreset: LandingVideoFramePreset
}): Promise<{ error?: string; success?: boolean }> {
  const ctx = await requireOwnedBusiness()
  if (!ctx.ok) return { error: ctx.error }

  const landingGate = await requireLandingWrite(ctx.business.id)
  if (landingGate?.error) return { error: landingGate.error }

  if (!LANDING_VIDEO_SLOTS.includes(input.slot)) {
    return { error: 'Slot de vídeo inválido.' }
  }

  const frame_preset = normalizeLandingVideoFramePreset(input.framePreset)

  const { data: row, error: selErr } = await ctx.supabase
    .from(TABLE)
    .select('id')
    .eq('business_id', ctx.business.id)
    .eq('slot', input.slot)
    .maybeSingle()

  if (selErr) return { error: GENERIC_ERROR }
  if (!row) {
    return { error: 'Adicione um vídeo neste slot antes de escolher o formato.' }
  }

  const { error } = await ctx.supabase
    .from(TABLE)
    .update({ frame_preset })
    .eq('business_id', ctx.business.id)
    .eq('slot', input.slot)

  if (error) return { error: GENERIC_ERROR }

  revalidatePath('/b/dashboard/profile')
  revalidatePath('/b/dashboard/config/publicpage/landing/videos')
  revalidatePath(`/${ctx.business.slug}`)
  return { success: true }
}

