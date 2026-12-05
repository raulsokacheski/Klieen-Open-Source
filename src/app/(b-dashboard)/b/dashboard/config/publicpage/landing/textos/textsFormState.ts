import type { LandingTextPatch } from '@/lib/actions/landingPage'
import {
  updateLandingTexts,
  updateLandingUiTexts,
} from '@/lib/actions/landingPage'
import type { LandingSettings } from '@/lib/landing-types'
import { HERO_CTA_UI_DEFAULTS, HERO_CTA_UI_KEYS, type HeroCtaUiKey } from '@/lib/landing-hero-ctas'
import {
  ALL_TEXT_KEYS,
  ALL_UI_KEYS,
  type TextFieldKey,
  type UiFieldKey,
} from './textsFormConfig'

export type TextsSavePayload = {
  texts: Record<TextFieldKey, string>
  ui: Record<UiFieldKey | HeroCtaUiKey, string>
}

export function buildInitialTextsPayload(settings: LandingSettings): TextsSavePayload {
  const texts = {} as Record<TextFieldKey, string>
  for (const key of ALL_TEXT_KEYS) {
    const raw = settings[key as keyof LandingSettings]
    texts[key] = typeof raw === 'string' ? raw : ''
  }

  const ui = {} as Record<UiFieldKey | HeroCtaUiKey, string>
  for (const key of ALL_UI_KEYS) {
    ui[key] = settings.ui_texts?.[key] ?? ''
  }
  for (const key of HERO_CTA_UI_KEYS) {
    const raw = settings.ui_texts?.[key]
    ui[key] = typeof raw === 'string' && raw.trim() !== '' ? raw.trim() : HERO_CTA_UI_DEFAULTS[key]
  }

  return { texts, ui }
}

export async function saveTextsPayload(payload: TextsSavePayload) {
  const textsPatch: LandingTextPatch = {}
  for (const key of ALL_TEXT_KEYS) {
    const value = payload.texts[key]
    textsPatch[key] = value
  }

  const uiPatch: Record<string, string> = {}
  for (const key of ALL_UI_KEYS) {
    uiPatch[key] = payload.ui[key]
  }
  for (const key of HERO_CTA_UI_KEYS) {
    uiPatch[key] = payload.ui[key] ?? ''
  }

  const [textsRes, uiRes] = await Promise.all([
    updateLandingTexts(textsPatch),
    updateLandingUiTexts(uiPatch),
  ])

  if (textsRes.error || uiRes.error) {
    return { error: textsRes.error ?? uiRes.error ?? 'Erro ao salvar.' }
  }
  return { success: true as const }
}
