import {
  LANDING_TEXT_FIELD_KEYS,
  type LandingTextFieldKey,
} from '@/lib/landing-texts'
import { DEFAULT_UI_TEXTS } from '@/lib/landing-types'

export type TextFieldKey = LandingTextFieldKey
export type UiFieldKey = keyof typeof DEFAULT_UI_TEXTS

export type TextsFormTab = 'hero' | 'sobre' | 'secoes' | 'interface'

export const TEXTS_FORM_TABS: { id: TextsFormTab; label: string }[] = [
  { id: 'hero', label: 'Primeira tela' },
  { id: 'sobre', label: 'Sobre a clínica' },
  { id: 'secoes', label: 'Outras partes' },
  { id: 'interface', label: 'Menu e botões' },
]

export type TextFieldDef = {
  key: TextFieldKey
  label: string
  type?: 'textarea'
  wide?: boolean
}

export type UiFieldDef = {
  key: UiFieldKey
  label: string
  readOnly?: boolean
}

export const HERO_FIELDS: TextFieldDef[] = [
  { key: 'hero_kicker', label: 'Texto acima do título' },
  { key: 'hero_tagline', label: 'Título principal' },
  { key: 'hero_cta_label', label: 'Texto do botão principal' },
  { key: 'hero_secondary_cta', label: 'Texto do botão secundário' },
  { key: 'hero_scroll_label', label: 'Texto de rolagem' },
]

export const ABOUT_FIELDS: TextFieldDef[] = [
  { key: 'about_kicker', label: 'Texto acima do título' },
  { key: 'about_title', label: 'Título da seção' },
  { key: 'about_text', label: 'Texto principal', type: 'textarea', wide: true },
  { key: 'about_text2', label: 'Texto complementar', type: 'textarea', wide: true },
]

export const LP_SECTION_GROUPS: { title: string; fields: TextFieldDef[] }[] = [
  {
    title: 'Unidades',
    fields: [
      { key: 'units_kicker', label: 'Texto acima do título' },
      { key: 'units_title', label: 'Título da seção' },
      { key: 'units_subtitle', label: 'Texto de apoio' },
      { key: 'units_hours_text', label: 'Texto dos horários', type: 'textarea', wide: true },
      { key: 'units_actions_heading', label: 'Título das ações' },
    ],
  },
  {
    title: 'Galeria',
    fields: [
      { key: 'gallery_kicker', label: 'Texto acima do título' },
      { key: 'gallery_title', label: 'Título da seção' },
      { key: 'gallery_subtitle', label: 'Texto de apoio' },
    ],
  },
  {
    title: 'Vídeo',
    fields: [
      { key: 'video_kicker', label: 'Texto acima do título' },
      { key: 'video_title', label: 'Título da seção' },
      { key: 'video_text', label: 'Texto da seção', type: 'textarea', wide: true },
    ],
  },
  {
    title: 'Serviços',
    fields: [
      { key: 'services_kicker', label: 'Texto acima do título' },
      { key: 'services_title', label: 'Título da seção' },
      { key: 'services_subtitle', label: 'Texto de apoio' },
    ],
  },
  {
    title: 'Profissionais',
    fields: [
      { key: 'professionals_kicker', label: 'Texto acima do título' },
      { key: 'professionals_title', label: 'Título da seção' },
      { key: 'professionals_subtitle', label: 'Texto de apoio' },
    ],
  },
]

export const UI_GROUPS: { title: string; fields: UiFieldDef[] }[] = [
  {
    title: 'Menu',
    fields: [
      { key: 'menu_sobre', label: 'Sobre' },
      { key: 'menu_unidades', label: 'Unidades' },
      { key: 'menu_galeria', label: 'Galeria' },
      { key: 'menu_video', label: 'Vídeo' },
      { key: 'menu_colecoes', label: 'Serviços' },
      { key: 'menu_profissionais', label: 'Profissionais' },
      { key: 'mobile_menu_title', label: 'Título do menu mobile' },
      { key: 'bottom_nav_home_label', label: 'Início (barra inferior)' },
    ],
  },
  {
    title: 'Botões',
    fields: [
      { key: 'btn_whatsapp', label: 'WhatsApp' },
      { key: 'btn_mapa', label: 'Mapa' },
      { key: 'btn_instagram', label: 'Instagram' },
      { key: 'btn_facebook', label: 'Facebook' },
      { key: 'btn_site', label: 'Site' },
      { key: 'btn_linkedin', label: 'LinkedIn' },
      { key: 'unit_actions_heading', label: 'Título das ações' },
      { key: 'header_cta_label', label: 'Botão do topo' },
      { key: 'bottom_nav_cta_label', label: 'Botão da barra inferior' },
      { key: 'services_cta_label', label: 'Botão da seção Serviços' },
      { key: 'professionals_cta_label', label: 'Botão da seção Profissionais' },
    ],
  },
  {
    title: 'Mensagens com nome da unidade',
    fields: [
      { key: 'unit_card_kicker', label: 'Título pequeno da unidade', readOnly: true },
      { key: 'unit_cta_whatsapp_hint', label: 'WhatsApp', readOnly: true },
      { key: 'unit_cta_map_hint', label: 'Mapa', readOnly: true },
      { key: 'unit_cta_instagram_hint', label: 'Instagram', readOnly: true },
      { key: 'unit_cta_facebook_hint', label: 'Facebook', readOnly: true },
      { key: 'unit_cta_website_hint', label: 'Site', readOnly: true },
    ],
  },
  {
    title: 'Outros',
    fields: [
      { key: 'video_detail_text', label: 'Texto abaixo do vídeo' },
      { key: 'whatsapp_float_text', label: 'Texto do WhatsApp flutuante' },
      { key: 'whatsapp_message', label: 'Mensagem enviada no WhatsApp' },
      { key: 'services_empty_text', label: 'Sem serviços cadastrados' },
      { key: 'services_price_on_request_text', label: 'Preço sob consulta' },
      { key: 'footer_copyright_text', label: 'Rodapé: direitos autorais' },
      { key: 'footer_terms_label', label: 'Rodapé: Termos de Uso' },
      { key: 'footer_privacy_label', label: 'Rodapé: Política de Privacidade' },
      { key: 'footer_cookies_label', label: 'Rodapé: Política de Cookies' },
      { key: 'footer_powered_by_text', label: 'Rodapé: texto da assinatura' },
    ],
  },
]

export const ALL_TEXT_KEYS: TextFieldKey[] = [...LANDING_TEXT_FIELD_KEYS]

export const ALL_UI_KEYS: UiFieldKey[] = UI_GROUPS.flatMap((g) => g.fields.map((f) => f.key))
