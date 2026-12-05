/**
 * Estado inicial vazio da LP (settings sem galeria/vídeos).
 */

import type { SupabaseClient } from '@supabase/supabase-js'
import {
  LANDING_SECTION_KEYS,
  normalizeSectionOrder,
  withSectionEnabledDefaults,
} from '@/lib/landing-types'

const LP_COLOR_DEFAULTS = {
  lp_button_primary_hex: null as string | null,
  lp_header_bg_hex: null as string | null,
  lp_header_text_hex: null as string | null,
  lp_header_cta_bg_hex: null as string | null,
  lp_header_cta_text_hex: null as string | null,
  lp_header_cta_animation: 'glow' as const,
}

export function buildDefaultLandingSettingsRow(businessId: string) {
  const enabled = withSectionEnabledDefaults(null)
  const enabledRecord: Record<string, boolean> = {}
  for (const k of LANDING_SECTION_KEYS) {
    enabledRecord[k] = enabled[k]
  }
  return {
    business_id: businessId,
    landing_logo_url: null as string | null,
    landing_logo_layout: 'square' as const,
    landing_header_logo_url: null as string | null,
    landing_header_logo_layout: 'square' as const,
    landing_header_logo_enabled: true,
    landing_hero_logo_url: null as string | null,
    landing_hero_logo_layout: 'square' as const,
    landing_hero_logo_enabled: true,
    palette_preset: 'teal' as const,
    palette_primary_hex: null as string | null,
    ...LP_COLOR_DEFAULTS,
    hero_kicker: null,
    hero_tagline: null,
    hero_cta_label: null,
    hero_secondary_cta: null,
    hero_scroll_label: null,
    about_kicker: null,
    about_title: null,
    about_text: null,
    about_text2: null,
    about_image_url: null,
    units_kicker: null,
    units_title: null,
    units_subtitle: null,
    units_hours_text: null,
    units_actions_heading: null,
    gallery_kicker: null,
    gallery_title: null,
    gallery_subtitle: null,
    video_kicker: null,
    video_title: null,
    video_text: null,
    services_kicker: null,
    services_title: null,
    services_subtitle: null,
    professionals_kicker: null,
    professionals_title: null,
    professionals_subtitle: null,
    section_order: normalizeSectionOrder(null),
    section_enabled: enabledRecord,
    ui_texts: {} as Record<string, never>,
  }
}

export async function persistInitialLandingSettings(
  supabase: SupabaseClient,
  businessId: string,
): Promise<boolean> {
  const row = buildDefaultLandingSettingsRow(businessId)
  const { error } = await supabase
    .from('business_landing_settings')
    .upsert(row, { onConflict: 'business_id' })
  return !error
}
