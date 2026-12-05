'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/db-client/server'
import { getUserBusiness } from '@/lib/actions/business'
import {
  LANDING_PALETTES,
  isValidHex,
  normalizeHex,
  type LandingPaletteId,
} from '@/lib/landing-palettes'
import {
  HERO_CTA_TARGETS,
  HERO_CTA_UI_DEFAULTS,
  HERO_CTA_UI_KEYS,
} from '@/lib/landing-hero-ctas'
import {
  DEFAULT_LANDING_HEADER_CTA_ANIMATION,
  LANDING_HEADER_CTA_ANIMATION_IDS,
  LANDING_SECTION_KEYS,
  type LandingHeaderCtaAnimationId,
  type LandingLogoLayout,
  type LandingLogoSlot,
  type LandingSectionEnabled,
  type LandingSectionKey,
  type LandingSettings,
  type LandingUiTexts,
  normalizeLandingHeaderCtaAnimation,
  normalizeSectionOrder,
  withSectionEnabledDefaults,
  withUiTextDefaults,
} from '@/lib/landing-types'
import { LANDING_TEXT_FIELD_KEYS } from '@/lib/landing-texts'
import { persistInitialLandingSettings } from '@/lib/landing-default-settings'
import { validateLandingImageUrl } from '@/lib/safeMediaUrl'
import {
  BUSINESS_ASSETS_BUCKET,
  removeMediaUrlsBestEffort,
  removeReplacedMediaBestEffort,
} from '@/lib/storage/media-cleanup'

const SETTINGS_TABLE = 'business_landing_settings'

const GENERIC_ERROR = 'Não foi possível concluir a operação. Tente novamente.'

type ActionResult = { error?: string; success?: boolean }


// ── Authorization helper ─────────────────────────────────────────────────────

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

export async function requireLandingWrite(businessId: string): Promise<ActionResult | null> {
  const { requireBusinessOwnerPlanFeature } = await import('@/lib/plans/plan-gates')
  const gate = await requireBusinessOwnerPlanFeature(businessId, 'landing_customization', 'update')
  if ('error' in gate) return { error: gate.error }
  return null
}


// ── Read ─────────────────────────────────────────────────────────────────────

/**
 * Returns the current owner's landing settings, initializing a default row
 * on the first read so the admin UI always has something to render.
 */
export async function getOrInitLandingSettings(): Promise<
  { error: string } | { settings: LandingSettings }
> {
  const ctx = await requireOwnedBusiness()
  if (!ctx.ok) return { error: ctx.error }

  const { data, error } = await ctx.supabase
    .from(SETTINGS_TABLE)
    .select('*')
    .eq('business_id', ctx.business.id)
    .maybeSingle()

  if (error) return { error: GENERIC_ERROR }

  if (data) return { settings: normalizeSettingsRow(data) }

  const seeded = await persistInitialLandingSettings(ctx.supabase, ctx.business.id)
  if (!seeded) return { error: GENERIC_ERROR }

  const { data: created, error: reloadErr } = await ctx.supabase
    .from(SETTINGS_TABLE)
    .select('*')
    .eq('business_id', ctx.business.id)
    .maybeSingle()

  if (reloadErr || !created) return { error: GENERIC_ERROR }
  return { settings: normalizeSettingsRow(created) }
}

function optionalTrimmedOrNull(row: Record<string, unknown>, key: string): string | null {
  const v = row[key]
  return typeof v === 'string' && v.trim() !== '' ? v.trim() : null
}

function normalizeLogoLayout(raw: unknown): LandingLogoLayout {
  return raw === 'horizontal' ? 'horizontal' : 'square'
}

function normalizeLogoUrl(raw: unknown): string | null {
  return typeof raw === 'string' && raw.trim() !== '' ? raw.trim() : null
}

function normalizeLogoEnabled(raw: unknown): boolean {
  return raw !== false
}

function normalizeLogoSlotFields(
  row: Record<string, unknown>,
  prefix: 'landing_header' | 'landing_hero',
  legacyUrl: string | null,
  legacyLayout: LandingLogoLayout,
) {
  const urlKey = `${prefix}_logo_url`
  const layoutKey = `${prefix}_logo_layout`
  const enabledKey = `${prefix}_logo_enabled`

  if (!(urlKey in row)) {
    return {
      url: legacyUrl,
      layout: legacyLayout,
      enabled: legacyUrl !== null,
    }
  }

  return {
    url: normalizeLogoUrl(row[urlKey]),
    layout: normalizeLogoLayout(row[layoutKey]),
    enabled: normalizeLogoEnabled(row[enabledKey]),
  }
}

function normalizeSettingsRow(row: Record<string, unknown>): LandingSettings {
  const landing_logo_layout = normalizeLogoLayout(row.landing_logo_layout)
  const landing_logo_url = normalizeLogoUrl(row.landing_logo_url)
  const header = normalizeLogoSlotFields(
    row,
    'landing_header',
    landing_logo_url,
    landing_logo_layout,
  )
  const hero = normalizeLogoSlotFields(row, 'landing_hero', landing_logo_url, landing_logo_layout)

  return {
    ...row,
    landing_logo_url,
    landing_logo_layout,
    landing_header_logo_url: header.url,
    landing_header_logo_layout: header.layout,
    landing_header_logo_enabled: header.enabled,
    landing_hero_logo_url: hero.url,
    landing_hero_logo_layout: hero.layout,
    landing_hero_logo_enabled: hero.enabled,
    lp_button_primary_hex: optionalTrimmedOrNull(row, 'lp_button_primary_hex'),
    lp_header_bg_hex: optionalTrimmedOrNull(row, 'lp_header_bg_hex'),
    lp_header_text_hex: optionalTrimmedOrNull(row, 'lp_header_text_hex'),
    lp_header_cta_bg_hex: optionalTrimmedOrNull(row, 'lp_header_cta_bg_hex'),
    lp_header_cta_text_hex: optionalTrimmedOrNull(row, 'lp_header_cta_text_hex'),
    lp_header_cta_animation: normalizeLandingHeaderCtaAnimation(row.lp_header_cta_animation),
    section_order: normalizeSectionOrder(row.section_order as string[] | null),
    section_enabled: withSectionEnabledDefaults(
      (row.section_enabled as Partial<Record<string, boolean>> | null) ?? null,
    ),
    ui_texts: withUiTextDefaults((row.ui_texts as LandingUiTexts | null) ?? {}),
  } as LandingSettings
}


// ── Update: palette ──────────────────────────────────────────────────────────

function parseOptionalHexField(
  value: string | null | undefined,
  label: string,
): { ok: true; hex: string | null } | { ok: false; error: string } {
  if (value == null || value.trim() === '') return { ok: true, hex: null }
  const t = value.trim()
  if (!isValidHex(t)) return { ok: false, error: `${label}: use formato #RRGGBB.` }
  return { ok: true, hex: normalizeHex(t) }
}

function parseHeaderCtaAnimation(
  value: unknown,
): { ok: true; id: LandingHeaderCtaAnimationId } | { ok: false } {
  if (typeof value !== 'string') return { ok: false }
  if (!(LANDING_HEADER_CTA_ANIMATION_IDS as readonly string[]).includes(value)) {
    return { ok: false }
  }
  return { ok: true, id: value as LandingHeaderCtaAnimationId }
}

export async function updateLandingPalette(input: {
  preset: LandingPaletteId
  primaryHex?: string | null
  lp_button_primary_hex?: string | null
  lp_header_bg_hex?: string | null
  lp_header_text_hex?: string | null
  lp_header_cta_bg_hex?: string | null
  lp_header_cta_text_hex?: string | null
  lp_header_cta_animation?: LandingHeaderCtaAnimationId
}): Promise<ActionResult> {
  const ctx = await requireOwnedBusiness()
  if (!ctx.ok) return { error: ctx.error }

  const landingGate = await requireLandingWrite(ctx.business.id)
  if (landingGate) return landingGate

  if (!(input.preset in LANDING_PALETTES)) {
    return { error: 'Paleta inválida.' }
  }

  const primary = input.primaryHex
  if (primary != null && primary !== '' && !isValidHex(primary)) {
    return { error: 'Cor primária inválida (use formato #RRGGBB).' }
  }

  const b = parseOptionalHexField(input.lp_button_primary_hex ?? null, 'Botões')
  if (!b.ok) return { error: b.error }
  const hb = parseOptionalHexField(input.lp_header_bg_hex ?? null, 'Fundo do header')
  if (!hb.ok) return { error: hb.error }
  const ht = parseOptionalHexField(input.lp_header_text_hex ?? null, 'Texto do header')
  if (!ht.ok) return { error: ht.error }
  const hcb = parseOptionalHexField(input.lp_header_cta_bg_hex ?? null, 'Botão Agendar (fundo)')
  if (!hcb.ok) return { error: hcb.error }
  const hct = parseOptionalHexField(input.lp_header_cta_text_hex ?? null, 'Botão Agendar (texto)')
  if (!hct.ok) return { error: hct.error }

  const anim =
    input.lp_header_cta_animation !== undefined
      ? parseHeaderCtaAnimation(input.lp_header_cta_animation)
      : { ok: true as const, id: DEFAULT_LANDING_HEADER_CTA_ANIMATION }
  if (!anim.ok) return { error: 'Animação do botão Agendar inválida.' }

  const { error } = await ctx.supabase
    .from(SETTINGS_TABLE)
    .upsert(
      {
        business_id: ctx.business.id,
        palette_preset: input.preset,
        palette_primary_hex:
          primary == null || primary === '' ? null : normalizeHex(primary),
        lp_button_primary_hex: b.hex,
        lp_header_bg_hex: hb.hex,
        lp_header_text_hex: ht.hex,
        lp_header_cta_bg_hex: hcb.hex,
        lp_header_cta_text_hex: hct.hex,
        lp_header_cta_animation: anim.id,
      },
      { onConflict: 'business_id' },
    )

  if (error) return { error: GENERIC_ERROR }

  revalidatePath('/b/dashboard/profile')
  revalidatePath('/b/dashboard/config/publicpage/landing/aparencia')
  revalidatePath(`/${ctx.business.slug}`)
  return { success: true }
}

export async function updateLandingLogoSlot(input: {
  slot: LandingLogoSlot
  logoUrl: string | null
  layout: LandingLogoLayout
  enabled: boolean
}): Promise<ActionResult> {
  const ctx = await requireOwnedBusiness()
  if (!ctx.ok) return { error: ctx.error }

  const landingGate = await requireLandingWrite(ctx.business.id)
  if (landingGate) return landingGate

  if (input.layout !== 'square' && input.layout !== 'horizontal') {
    return { error: 'Formato do logo inválido.' }
  }

  let logoUrl: string | null = null
  if (typeof input.logoUrl === 'string' && input.logoUrl.trim() !== '') {
    const checked = validateLandingImageUrl(input.logoUrl.trim())
    if (!checked.ok) return { error: checked.error }
    logoUrl = checked.url.slice(0, 2048)
  }

  const columnBySlot = {
    header: {
      url: 'landing_header_logo_url',
      layout: 'landing_header_logo_layout',
      enabled: 'landing_header_logo_enabled',
    },
    hero: {
      url: 'landing_hero_logo_url',
      layout: 'landing_hero_logo_layout',
      enabled: 'landing_hero_logo_enabled',
    },
  } as const

  const cols = columnBySlot[input.slot]

  const { data: currentLogo } = await ctx.supabase
    .from(SETTINGS_TABLE)
    .select(cols.url)
    .eq('business_id', ctx.business.id)
    .maybeSingle()

  const { error } = await ctx.supabase.from(SETTINGS_TABLE).upsert(
    {
      business_id: ctx.business.id,
      [cols.url]: logoUrl,
      [cols.layout]: input.layout,
      [cols.enabled]: input.enabled,
    },
    { onConflict: 'business_id' },
  )

  if (error) return { error: GENERIC_ERROR }

  removeReplacedMediaBestEffort(BUSINESS_ASSETS_BUCKET, [
    {
      previous: (currentLogo as Record<string, string | null> | null)?.[cols.url],
      next: logoUrl,
    },
  ])

  revalidatePath('/b/dashboard/profile')
  revalidatePath('/b/dashboard/config/publicpage/landing/aparencia')
  revalidatePath(`/${ctx.business.slug}`)
  return { success: true }
}

/** @deprecated Prefer updateLandingLogoSlot */
export async function updateLandingLogo(input: {
  logoUrl: string | null
  layout: LandingLogoLayout
}): Promise<ActionResult> {
  const enabled = input.logoUrl != null && input.logoUrl.trim() !== ''
  const header = await updateLandingLogoSlot({
    slot: 'header',
    logoUrl: input.logoUrl,
    layout: input.layout,
    enabled,
  })
  if (header.error) return header
  return updateLandingLogoSlot({
    slot: 'hero',
    logoUrl: input.logoUrl,
    layout: input.layout,
    enabled,
  })
}


// ── Update: textos ───────────────────────────────────────────────────────────

const TEXT_FIELDS = LANDING_TEXT_FIELD_KEYS

export type LandingTextPatch = Partial<Record<(typeof TEXT_FIELDS)[number], string | null>>

export async function updateLandingTexts(patch: LandingTextPatch): Promise<ActionResult> {
  const ctx = await requireOwnedBusiness()
  if (!ctx.ok) return { error: ctx.error }

  const landingGate = await requireLandingWrite(ctx.business.id)
  if (landingGate) return landingGate

  let previousAboutImage: string | null | undefined
  if ('about_image_url' in patch) {
    const { data: currentAbout } = await ctx.supabase
      .from(SETTINGS_TABLE)
      .select('about_image_url')
      .eq('business_id', ctx.business.id)
      .maybeSingle()
    previousAboutImage = (currentAbout as { about_image_url?: string | null } | null)
      ?.about_image_url
  }

  const sanitized: Record<string, string | null> = { business_id: ctx.business.id }
  for (const field of TEXT_FIELDS) {
    if (field in patch) {
      const value = patch[field]
      if (field === 'about_image_url' && typeof value === 'string' && value.trim() !== '') {
        const checked = validateLandingImageUrl(value)
        if (!checked.ok) return { error: checked.error }
        sanitized[field] = checked.url.slice(0, 2048)
        continue
      }
      if (field === 'about_image_url') {
        sanitized[field] = null
        continue
      }
      sanitized[field] =
        typeof value === 'string'
          ? value.trim().slice(0, 1000)
          : null
    }
  }

  const { error } = await ctx.supabase
    .from(SETTINGS_TABLE)
    .upsert(sanitized, { onConflict: 'business_id' })

  if (error) return { error: GENERIC_ERROR }

  if ('about_image_url' in patch) {
    removeReplacedMediaBestEffort(BUSINESS_ASSETS_BUCKET, [
      { previous: previousAboutImage, next: sanitized.about_image_url ?? null },
    ])
  }

  revalidatePath('/b/dashboard/profile')
  revalidatePath('/b/dashboard/config/publicpage/landing/textos')
  revalidatePath(`/${ctx.business.slug}`)
  return { success: true }
}


// ── Update: UI texts (jsonb) ─────────────────────────────────────────────────

export async function updateLandingUiTexts(uiTexts: LandingUiTexts): Promise<ActionResult> {
  const ctx = await requireOwnedBusiness()
  if (!ctx.ok) return { error: ctx.error }

  const landingGate = await requireLandingWrite(ctx.business.id)
  if (landingGate) return landingGate

  const cleaned: LandingUiTexts = {}
  for (const [key, value] of Object.entries(uiTexts ?? {})) {
    if (typeof value === 'string') {
      ;(cleaned as Record<string, string>)[key] = value.trim().slice(0, 500)
    }
  }

  for (const key of HERO_CTA_UI_KEYS) {
    const raw = (cleaned as Record<string, string | undefined>)[key]
    if (key === 'hero_primary_enabled' || key === 'hero_secondary_enabled') {
      ;(cleaned as Record<string, string>)[key] = raw === '1' ? '1' : '0'
      continue
    }
    const v = raw?.trim().toLowerCase()
    ;(cleaned as Record<string, string>)[key] =
      v && (HERO_CTA_TARGETS as readonly string[]).includes(v)
        ? v
        : HERO_CTA_UI_DEFAULTS[key]
  }

  const { error } = await ctx.supabase
    .from(SETTINGS_TABLE)
    .upsert(
      { business_id: ctx.business.id, ui_texts: cleaned },
      { onConflict: 'business_id' },
    )

  if (error) return { error: GENERIC_ERROR }

  revalidatePath('/b/dashboard/profile')
  revalidatePath('/b/dashboard/config/publicpage/landing/textos')
  revalidatePath(`/${ctx.business.slug}`)
  return { success: true }
}


// ── Update: order + enabled ──────────────────────────────────────────────────

export async function updateLandingSectionsOrderAndEnabled(input: {
  order: LandingSectionKey[]
  enabled: LandingSectionEnabled
}): Promise<ActionResult> {
  const ctx = await requireOwnedBusiness()
  if (!ctx.ok) return { error: ctx.error }

  const landingGate = await requireLandingWrite(ctx.business.id)
  if (landingGate) return landingGate

  // Defensive normalize so we never persist invalid keys
  const normalizedOrder = normalizeSectionOrder(input.order)

  const enabled: Record<string, boolean> = {}
  for (const key of LANDING_SECTION_KEYS) {
    enabled[key] = input.enabled?.[key] !== false
  }

  const { error } = await ctx.supabase
    .from(SETTINGS_TABLE)
    .upsert(
      {
        business_id: ctx.business.id,
        section_order: normalizedOrder,
        section_enabled: enabled,
      },
      { onConflict: 'business_id' },
    )

  if (error) return { error: GENERIC_ERROR }

  revalidatePath('/b/dashboard/profile')
  revalidatePath('/b/dashboard/config/publicpage/landing/secoes')
  revalidatePath(`/${ctx.business.slug}`)
  return { success: true }
}

