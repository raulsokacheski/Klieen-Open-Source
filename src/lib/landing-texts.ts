import type { LandingSettings } from './landing-types'

export const LANDING_TEXT_FIELD_KEYS = [
  'hero_kicker',
  'hero_tagline',
  'hero_cta_label',
  'hero_secondary_cta',
  'hero_scroll_label',
  'about_kicker',
  'about_title',
  'about_text',
  'about_text2',
  'about_image_url',
  'units_kicker',
  'units_title',
  'units_subtitle',
  'units_hours_text',
  'units_actions_heading',
  'gallery_kicker',
  'gallery_title',
  'gallery_subtitle',
  'video_kicker',
  'video_title',
  'video_text',
  'services_kicker',
  'services_title',
  'services_subtitle',
  'professionals_kicker',
  'professionals_title',
  'professionals_subtitle',
] as const

export type LandingTextFieldKey = (typeof LANDING_TEXT_FIELD_KEYS)[number]

export type LandingTextDefaultsContext = {
  hasUnits?: boolean
}

const STATIC_DEFAULT_LANDING_TEXTS: Record<
  Exclude<LandingTextFieldKey, 'about_image_url' | 'hero_cta_label'>,
  string
> = {
  hero_kicker: 'Atendimento humano e especializado',
  hero_tagline: '',
  hero_secondary_cta: 'Ver serviços',
  hero_scroll_label: 'Conheça mais',
  about_kicker: 'Quem somos',
  about_title: 'Cuidado de verdade em cada detalhe',
  about_text: '',
  about_text2: '',
  units_kicker: 'Onde estamos',
  units_title: 'Nossas unidades',
  units_subtitle: '',
  units_hours_text: '',
  units_actions_heading: 'Ações nesta unidade',
  gallery_kicker: 'Galeria',
  gallery_title: 'Nosso ambiente',
  gallery_subtitle: 'Um espaço pensado para tornar a sua experiência mais confortável.',
  video_kicker: 'Assista',
  video_title: 'Conheça o nosso atendimento',
  video_text: '',
  services_kicker: 'Serviços',
  services_title: 'Soluções para você',
  services_subtitle: 'Conheça os serviços disponíveis e agende online em poucos cliques.',
  professionals_kicker: 'Equipe',
  professionals_title: 'Conheça nossos profissionais',
  professionals_subtitle:
    'Perfis com apresentação e redes sociais para o paciente conhecer melhor quem vai atender.',
}

export function getDefaultLandingTextValue(
  key: Exclude<LandingTextFieldKey, 'about_image_url'>,
  context: LandingTextDefaultsContext = {},
): string {
  if (key === 'hero_cta_label') {
    return context.hasUnits ? 'Ver unidades' : 'Agendar agora'
  }

  return STATIC_DEFAULT_LANDING_TEXTS[key]
}

export function withLandingTextDefaults(
  settings: LandingSettings,
  context: LandingTextDefaultsContext = {},
): LandingSettings {
  const next = { ...settings }

  for (const key of LANDING_TEXT_FIELD_KEYS) {
    if (key === 'about_image_url') continue

    const rawValue = next[key]
    if (rawValue == null) {
      next[key] = getDefaultLandingTextValue(key, context)
    }
  }

  return next
}
