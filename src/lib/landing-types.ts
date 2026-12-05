/**
 * Shared types for the public Landing Page template.
 * Pure types — safe to import from server or client.
 */

import type { LandingPaletteId } from './landing-palettes'
import type { LandingVideoFramePreset } from './videoFramePreset'

export type LandingSectionKey =
  | 'sobre'
  | 'unidades'
  | 'galeria'
  | 'video_carrossel'
  | 'video_1'
  | 'video_2'
  | 'colecoes'
  | 'profissionais'

export const LANDING_SECTION_KEYS: LandingSectionKey[] = [
  'sobre',
  'unidades',
  'galeria',
  'video_carrossel',
  'video_1',
  'video_2',
  'colecoes',
  'profissionais',
]

export const LANDING_SECTION_LABELS: Record<LandingSectionKey, string> = {
  sobre: 'Sobre',
  unidades: 'Unidades',
  galeria: 'Galeria',
  video_carrossel: 'Vídeo (carrossel)',
  video_1: 'Vídeo 1',
  video_2: 'Vídeo 2',
  colecoes: 'Serviços / Coleções',
  profissionais: 'Profissionais',
}

export type LandingVideoSlot =
  | 'carousel_1'
  | 'carousel_2'
  | 'carousel_3'
  | 'single_1'
  | 'single_2'

export const LANDING_VIDEO_SLOTS: LandingVideoSlot[] = [
  'carousel_1',
  'carousel_2',
  'carousel_3',
  'single_1',
  'single_2',
]

/** Section enabled flags (always all keys present, default true). */
export type LandingSectionEnabled = Record<LandingSectionKey, boolean>

/**
 * UI-text strings used across the Landing template.
 * Open-ended record kept in JSONB; helpers below provide defaults.
 */
export interface LandingUiTexts {
  menu_sobre?: string
  menu_unidades?: string
  menu_galeria?: string
  menu_video?: string
  menu_colecoes?: string
  menu_profissionais?: string

  btn_instagram?: string
  btn_whatsapp?: string
  btn_mapa?: string
  btn_facebook?: string
  btn_site?: string
  btn_linkedin?: string

  unit_actions_heading?: string
  unit_card_kicker?: string
  unit_cta_whatsapp_hint?: string
  unit_cta_map_hint?: string
  unit_cta_instagram_hint?: string
  unit_cta_facebook_hint?: string
  unit_cta_website_hint?: string

  header_cta_label?: string
  mobile_menu_title?: string
  services_empty_text?: string
  services_price_on_request_text?: string
  services_cta_label?: string
  professionals_summary_fallback_text?: string
  professionals_empty_social_text?: string
  professionals_cta_label?: string
  bottom_nav_home_label?: string
  bottom_nav_cta_label?: string
  footer_copyright_text?: string
  footer_terms_label?: string
  footer_privacy_label?: string
  footer_cookies_label?: string
  footer_powered_by_text?: string
  video_detail_text?: string
  whatsapp_float_text?: string
  whatsapp_message?: string
  hero_secondary_cta?: string
  /** '1' | '0' — exibir botão principal no hero */
  hero_primary_enabled?: string
  /** '1' | '0' — exibir botão secundário no hero */
  hero_secondary_enabled?: string
  /** unidades | agendar | colecoes | vazio = automático */
  hero_primary_target?: string
  /** unidades | agendar | colecoes */
  hero_secondary_target?: string
}

export const DEFAULT_UI_TEXTS: Required<LandingUiTexts> = {
  menu_sobre: 'Sobre',
  menu_unidades: 'Unidades',
  menu_galeria: 'Galeria',
  menu_video: 'Vídeo',
  menu_colecoes: 'Serviços',
  menu_profissionais: 'Profissionais',

  btn_instagram: 'Instagram',
  btn_whatsapp: 'WhatsApp',
  btn_mapa: 'Ver rota no mapa',
  btn_facebook: 'Facebook',
  btn_site: 'Acessar site',
  btn_linkedin: 'LinkedIn',

  unit_actions_heading: 'Ações nesta unidade',
  unit_card_kicker: 'Unidade {place}',
  unit_cta_whatsapp_hint: 'Falar com a unidade {place}',
  unit_cta_map_hint: 'Google Maps · {place}',
  unit_cta_instagram_hint: 'Fotos e novidades · {place}',
  unit_cta_facebook_hint: 'Curtir página · {place}',
  unit_cta_website_hint: 'Ver site da unidade · {place}',

  header_cta_label: 'Agendar',
  mobile_menu_title: 'Navegação',
  services_empty_text: 'Nenhum serviço cadastrado ainda.',
  services_price_on_request_text: 'Sob consulta',
  services_cta_label: 'Agendar agora',
  professionals_summary_fallback_text: 'Apresentação deste profissional em breve.',
  professionals_empty_social_text: 'Redes sociais em atualização.',
  professionals_cta_label: 'Agendar atendimento',
  bottom_nav_home_label: 'Início',
  bottom_nav_cta_label: 'Agendar',
  footer_copyright_text: 'Todos os direitos reservados.',
  footer_terms_label: 'Termos de Uso',
  footer_privacy_label: 'Política de Privacidade',
  footer_cookies_label: 'Política de Cookies',
  footer_powered_by_text: 'Agendamento online por',
  video_detail_text: 'cuidado · confiança · estilo',
  whatsapp_float_text: 'Fale conosco',
  whatsapp_message: 'Olá! Vim pelo site.',
  hero_secondary_cta: 'Ver serviços',
  hero_primary_enabled: '1',
  hero_secondary_enabled: '1',
  hero_primary_target: 'agendar',
  hero_secondary_target: 'colecoes',
}

/** Formato do logo na barra e no hero da LP pública. */
export type LandingLogoLayout = 'square' | 'horizontal'

/** Slot de logo configurável na LP (cabeçalho ou início/hero). */
export type LandingLogoSlot = 'header' | 'hero'

/** Animação do botão «Agendar» no header da LP (configurável pelo negócio). */
export const LANDING_HEADER_CTA_ANIMATION_IDS = [
  'none',
  'pulse',
  'glow',
  'bounce',
  'wiggle',
] as const

export type LandingHeaderCtaAnimationId = (typeof LANDING_HEADER_CTA_ANIMATION_IDS)[number]

export const DEFAULT_LANDING_HEADER_CTA_ANIMATION: LandingHeaderCtaAnimationId = 'glow'

export const LANDING_HEADER_CTA_ANIMATION_OPTIONS: {
  id: LandingHeaderCtaAnimationId
  label: string
  hint: string
}[] = [
  { id: 'none', label: 'Sem animação', hint: 'Só o estilo de destaque estático.' },
  { id: 'pulse', label: 'Pulso', hint: 'Leve respiração em escala (chama atenção com suavidade).' },
  { id: 'glow', label: 'Brilho (padrão)', hint: 'Halo que pulsa — muito visível no scroll.' },
  { id: 'bounce', label: 'Leve salto', hint: 'Movimento vertical periódico.' },
  { id: 'wiggle', label: 'Tremor suave', hint: 'Inclinação sutil contínua (estilo “olhe aqui”).' },
]

export function normalizeLandingHeaderCtaAnimation(
  raw: unknown,
): LandingHeaderCtaAnimationId {
  if (
    typeof raw === 'string' &&
    (LANDING_HEADER_CTA_ANIMATION_IDS as readonly string[]).includes(raw)
  ) {
    return raw as LandingHeaderCtaAnimationId
  }
  return DEFAULT_LANDING_HEADER_CTA_ANIMATION
}

export interface LandingSettings {
  business_id: string

  palette_preset: LandingPaletteId
  palette_primary_hex: string | null

  /** Opcionais: sobrescrevem cores sem mudar a paleta base (null = usar padrão da paleta). */
  lp_button_primary_hex: string | null
  lp_header_bg_hex: string | null
  lp_header_text_hex: string | null
  lp_header_cta_bg_hex: string | null
  lp_header_cta_text_hex: string | null
  lp_header_cta_animation: LandingHeaderCtaAnimationId

  /** Logo legado (único). Mantido para retrocompat; preferir slots header/hero. */
  landing_logo_url: string | null
  landing_logo_layout: LandingLogoLayout

  landing_header_logo_url: string | null
  landing_header_logo_layout: LandingLogoLayout
  landing_header_logo_enabled: boolean

  landing_hero_logo_url: string | null
  landing_hero_logo_layout: LandingLogoLayout
  landing_hero_logo_enabled: boolean

  hero_kicker: string | null
  hero_tagline: string | null
  hero_cta_label: string | null
  hero_secondary_cta: string | null
  hero_scroll_label: string | null

  about_kicker: string | null
  about_title: string | null
  about_text: string | null
  about_text2: string | null
  about_image_url: string | null

  units_kicker: string | null
  units_title: string | null
  units_subtitle: string | null
  units_hours_text: string | null
  units_actions_heading: string | null

  gallery_kicker: string | null
  gallery_title: string | null
  gallery_subtitle: string | null

  video_kicker: string | null
  video_title: string | null
  video_text: string | null

  services_kicker: string | null
  services_title: string | null
  services_subtitle: string | null

  professionals_kicker: string | null
  professionals_title: string | null
  professionals_subtitle: string | null

  section_order: LandingSectionKey[]
  section_enabled: LandingSectionEnabled
  ui_texts: LandingUiTexts

  created_at: string
  updated_at: string
}

/** Máximo de fotos na galeria da landing (dashboard + LP). */
export const LANDING_GALLERY_MAX_ITEMS = 9

export interface LandingGalleryItem {
  id: string
  business_id: string
  image_url: string
  alt_text: string | null
  label: string | null
  sort_order: number
}

export interface LandingVideoItem {
  id: string
  business_id: string
  slot: LandingVideoSlot
  video_url: string
  sort_order: number
  /** Quadro na LP (painel); default 16:9 no banco. */
  frame_preset: LandingVideoFramePreset
  /** Imagem de capa para arquivo hospedado (evita tela preta antes do play). */
  poster_url?: string | null
}

/** Fills missing fields with safe defaults so the template can rely on them. */
export function withSectionEnabledDefaults(
  raw: Partial<Record<string, boolean>> | null | undefined,
): LandingSectionEnabled {
  const out: LandingSectionEnabled = {} as LandingSectionEnabled
  for (const k of LANDING_SECTION_KEYS) {
    out[k] = raw?.[k] !== false
  }
  return out
}

export function normalizeSectionOrder(
  raw: string[] | null | undefined,
): LandingSectionKey[] {
  const set = new Set<LandingSectionKey>()
  const out: LandingSectionKey[] = []
  for (const key of raw ?? []) {
    if (LANDING_SECTION_KEYS.includes(key as LandingSectionKey)) {
      const k = key as LandingSectionKey
      if (!set.has(k)) {
        set.add(k)
        out.push(k)
      }
    }
  }
  for (const k of LANDING_SECTION_KEYS) {
    if (!set.has(k)) out.push(k)
  }
  return out
}

export function withUiTextDefaults(raw: LandingUiTexts | null | undefined): Required<LandingUiTexts> {
  return { ...DEFAULT_UI_TEXTS, ...(raw ?? {}) }
}
