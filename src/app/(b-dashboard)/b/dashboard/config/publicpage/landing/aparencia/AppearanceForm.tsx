'use client'

import '@/app/[slug]/landing/landing.css'
import { useCallback, useMemo, useState } from 'react'
import { Check } from 'lucide-react'
import {
  LANDING_PALETTE_LIST,
  buildLandingCssVars,
  derivePalette,
  isValidHex,
  type LandingPaletteId,
} from '@/lib/landing-palettes'
import { updateLandingPalette } from '@/lib/actions/landingPage'
import {
  LANDING_HEADER_CTA_ANIMATION_OPTIONS,
  type LandingHeaderCtaAnimationId,
  type LandingLogoLayout,
  normalizeLandingHeaderCtaAnimation,
} from '@/lib/landing-types'
import { ProfileAutoSaveStatus } from '@/app/(b-dashboard)/b/dashboard/profile/ProfileAutoSaveStatus'
import { LandingLogoForm } from './LandingLogoForm'
import { HexColorField } from './HexColorField'
import { useDebouncedAutoSave } from '@/app/(b-dashboard)/b/dashboard/profile/useDebouncedAutoSave'
import { useDeferredRouteRefresh } from '@/app/(b-dashboard)/b/dashboard/profile/useDeferredRouteRefresh'

export type AppearanceSavePayload = {
  preset: string
  primaryHex: string
  buttonHex: string
  headerBgHex: string
  headerTextHex: string
  headerCtaBgHex: string
  headerCtaTextHex: string
  ctaAnimation: string
}

interface Props {
  userId: string
  initialHeaderLogoUrl: string | null
  initialHeaderLogoLayout: LandingLogoLayout
  initialHeaderLogoEnabled: boolean
  initialHeroLogoUrl: string | null
  initialHeroLogoLayout: LandingLogoLayout
  initialHeroLogoEnabled: boolean
  initialPreset: LandingPaletteId
  initialPrimaryHex: string | null
  initialLpButtonHex: string | null
  initialLpHeaderBgHex: string | null
  initialLpHeaderTextHex: string | null
  initialLpHeaderCtaBgHex: string | null
  initialLpHeaderCtaTextHex: string | null
  initialLpHeaderCtaAnimation: LandingHeaderCtaAnimationId
}

function emptyOrHex(v: string | null | undefined) {
  return v ?? ''
}

function optionalHexOk(v: string) {
  return v.trim() === '' || isValidHex(v.trim())
}

function trimOrNull(v: string): string | null {
  const t = v.trim()
  return t === '' ? null : t
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-xs font-bold uppercase tracking-widest text-outline">{children}</p>
  )
}

export function AppearanceForm({
  userId,
  initialHeaderLogoUrl,
  initialHeaderLogoLayout,
  initialHeaderLogoEnabled,
  initialHeroLogoUrl,
  initialHeroLogoLayout,
  initialHeroLogoEnabled,
  initialPreset,
  initialPrimaryHex,
  initialLpButtonHex,
  initialLpHeaderBgHex,
  initialLpHeaderTextHex,
  initialLpHeaderCtaBgHex,
  initialLpHeaderCtaTextHex,
  initialLpHeaderCtaAnimation,
}: Props) {
  const refreshRoute = useDeferredRouteRefresh()
  const [preset, setPreset] = useState<LandingPaletteId>(initialPreset)
  const [primaryHex, setPrimaryHex] = useState(emptyOrHex(initialPrimaryHex))
  const [buttonHex, setButtonHex] = useState(emptyOrHex(initialLpButtonHex))
  const [headerBgHex, setHeaderBgHex] = useState(emptyOrHex(initialLpHeaderBgHex))
  const [headerTextHex, setHeaderTextHex] = useState(emptyOrHex(initialLpHeaderTextHex))
  const [headerCtaBgHex, setHeaderCtaBgHex] = useState(emptyOrHex(initialLpHeaderCtaBgHex))
  const [headerCtaTextHex, setHeaderCtaTextHex] = useState(emptyOrHex(initialLpHeaderCtaTextHex))
  const [ctaAnimation, setCtaAnimation] = useState<LandingHeaderCtaAnimationId>(
    normalizeLandingHeaderCtaAnimation(initialLpHeaderCtaAnimation),
  )

  const customValid = optionalHexOk(primaryHex)
  const buttonOk = optionalHexOk(buttonHex)
  const headerBgOk = optionalHexOk(headerBgHex)
  const headerTextOk = optionalHexOk(headerTextHex)
  const headerCtaBgOk = optionalHexOk(headerCtaBgHex)
  const headerCtaTextOk = optionalHexOk(headerCtaTextHex)
  const allHexValid =
    customValid && buttonOk && headerBgOk && headerTextOk && headerCtaBgOk && headerCtaTextOk

  const savePayload: AppearanceSavePayload = useMemo(
    () => ({
      preset,
      primaryHex,
      buttonHex,
      headerBgHex,
      headerTextHex,
      headerCtaBgHex,
      headerCtaTextHex,
      ctaAnimation,
    }),
    [
      preset,
      primaryHex,
      buttonHex,
      headerBgHex,
      headerTextHex,
      headerCtaBgHex,
      headerCtaTextHex,
      ctaAnimation,
    ],
  )

  const performSave = useCallback(
    async (payload: AppearanceSavePayload) =>
      updateLandingPalette({
        preset: payload.preset as LandingPaletteId,
        primaryHex: trimOrNull(payload.primaryHex),
        lp_button_primary_hex: trimOrNull(payload.buttonHex),
        lp_header_bg_hex: trimOrNull(payload.headerBgHex),
        lp_header_text_hex: trimOrNull(payload.headerTextHex),
        lp_header_cta_bg_hex: trimOrNull(payload.headerCtaBgHex),
        lp_header_cta_text_hex: trimOrNull(payload.headerCtaTextHex),
        lp_header_cta_animation: payload.ctaAnimation as LandingHeaderCtaAnimationId,
      }),
    [],
  )

  const { status, errorMessage } = useDebouncedAutoSave({
    values: savePayload,
    enabled: allHexValid,
    save: performSave,
    onSuccess: refreshRoute,
  })

  const previewPalette = derivePalette(
    preset,
    primaryHex.trim() === '' ? null : primaryHex.trim(),
  )
  const previewCss = buildLandingCssVars(previewPalette, {
    lp_button_primary_hex: buttonHex.trim() === '' ? null : buttonHex.trim(),
    lp_header_bg_hex: headerBgHex.trim() === '' ? null : headerBgHex.trim(),
    lp_header_text_hex: headerTextHex.trim() === '' ? null : headerTextHex.trim(),
    lp_header_cta_bg_hex: headerCtaBgHex.trim() === '' ? null : headerCtaBgHex.trim(),
    lp_header_cta_text_hex: headerCtaTextHex.trim() === '' ? null : headerCtaTextHex.trim(),
  })

  const previewHeaderCtaAnimClass =
    ctaAnimation !== 'none' ? `lp-btn-header-cta--${ctaAnimation}` : ''

  const hexError = <p className="text-xs text-error mt-2">Use o formato #RRGGBB.</p>

  return (
    <div className="space-y-6 p-4 sm:p-6">
      <ProfileAutoSaveStatus
        status={!allHexValid && status === 'idle' ? 'idle' : status}
        errorMessage={!allHexValid ? null : errorMessage}
      />
      {!allHexValid && (
        <p className="text-xs text-on-surface-variant -mt-3" role="status">
          Corrija os campos em vermelho para salvar automaticamente.
        </p>
      )}

      <LandingLogoForm
        userId={userId}
        initialHeaderUrl={initialHeaderLogoUrl}
        initialHeaderLayout={initialHeaderLogoLayout}
        initialHeaderEnabled={initialHeaderLogoEnabled}
        initialHeroUrl={initialHeroLogoUrl}
        initialHeroLayout={initialHeroLogoLayout}
        initialHeroEnabled={initialHeroLogoEnabled}
      />

      <section className="space-y-3">
        <SectionTitle>Paleta</SectionTitle>
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
          {LANDING_PALETTE_LIST.map((palette) => {
            const active = preset === palette.id
            return (
              <button
                type="button"
                key={palette.id}
                onClick={() => setPreset(palette.id)}
                aria-pressed={active}
                className={[
                  'rounded-2xl p-3 border text-left transition-all cursor-pointer',
                  active
                    ? 'border-primary bg-primary/5 shadow-ambient'
                    : 'border-outline-variant/40 hover:border-primary/40',
                ].join(' ')}
              >
                <div className="flex items-center gap-2 mb-2">
                  <span
                    className="w-7 h-7 rounded-lg shrink-0 border border-outline-variant/30"
                    style={{ background: palette.primary }}
                  />
                  <span
                    className="w-7 h-7 rounded-lg shrink-0 border border-outline-variant/30"
                    style={{ background: palette.accent }}
                  />
                  <span
                    className="w-7 h-7 rounded-lg shrink-0 border border-outline-variant/30"
                    style={{ background: palette.surface }}
                  />
                </div>
                <div className="flex items-center justify-between gap-1">
                  <span className="text-sm font-semibold text-on-surface leading-tight">
                    {palette.label}
                  </span>
                  {active && <Check className="w-4 h-4 text-primary shrink-0" />}
                </div>
              </button>
            )
          })}
        </div>
      </section>

      <section className="border-t border-outline-variant/30 pt-6 space-y-3">
        <SectionTitle>Cor primária</SectionTitle>
        <HexColorField
          label="Sobrescrever paleta"
          value={primaryHex}
          fallbackHex={previewPalette.primary}
          valid={customValid}
          placeholder="#005061"
          onChange={setPrimaryHex}
          onClear={() => setPrimaryHex('')}
        />
        {!customValid && hexError}
      </section>

      <section className="border-t border-outline-variant/30 pt-6 space-y-5">
        <SectionTitle>Cores</SectionTitle>

        <HexColorField
          label="Botões do site"
          value={buttonHex}
          fallbackHex={previewPalette.primary}
          valid={buttonOk}
          onChange={setButtonHex}
          onClear={() => setButtonHex('')}
        />
        {!buttonOk && hexError}

        <div className="grid sm:grid-cols-2 gap-4">
          <HexColorField
            label="Fundo do header"
            value={headerBgHex}
            fallbackHex={previewPalette.surface}
            valid={headerBgOk}
            onChange={setHeaderBgHex}
            onClear={() => setHeaderBgHex('')}
          />
          <HexColorField
            label="Texto do header"
            value={headerTextHex}
            fallbackHex={previewPalette.onSurface}
            valid={headerTextOk}
            onChange={setHeaderTextHex}
            onClear={() => setHeaderTextHex('')}
          />
        </div>
        {(!headerBgOk || !headerTextOk) && hexError}

        <div className="grid sm:grid-cols-2 gap-4">
          <HexColorField
            label="Botão Agendar — fundo"
            value={headerCtaBgHex}
            fallbackHex={previewPalette.primary}
            valid={headerCtaBgOk}
            onChange={setHeaderCtaBgHex}
            onClear={() => setHeaderCtaBgHex('')}
          />
          <HexColorField
            label="Botão Agendar — texto"
            value={headerCtaTextHex}
            fallbackHex="#ffffff"
            valid={headerCtaTextOk}
            placeholder="#ffffff"
            onChange={setHeaderCtaTextHex}
            onClear={() => setHeaderCtaTextHex('')}
          />
        </div>
        {(!headerCtaBgOk || !headerCtaTextOk) && hexError}

        <div className="pt-2">
          <p className="text-xs font-semibold text-on-surface mb-2">Animação do botão Agendar</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5 gap-2">
            {LANDING_HEADER_CTA_ANIMATION_OPTIONS.map((opt) => {
              const active = ctaAnimation === opt.id
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setCtaAnimation(opt.id)}
                  aria-pressed={active}
                  className={[
                    'rounded-xl border px-3 py-2 text-sm font-semibold text-on-surface text-center cursor-pointer transition-all',
                    active
                      ? 'border-primary bg-primary/5 shadow-ambient'
                      : 'border-outline-variant/40 hover:border-primary/35',
                  ].join(' ')}
                >
                  {opt.label}
                </button>
              )
            })}
          </div>
        </div>
      </section>

      <section className="border-t border-outline-variant/30 pt-6 space-y-3">
        <SectionTitle>Prévia</SectionTitle>
        <div style={previewCss} className="space-y-3">
          <div
            className="rounded-xl overflow-hidden border border-outline-variant/40"
            style={{
              background: 'var(--lp-header-bg)',
              borderColor: 'color-mix(in srgb, var(--lp-header-text) 14%, transparent)',
            }}
          >
            <div className="flex items-center justify-between px-4 py-3 gap-3">
              <span
                className="font-semibold truncate min-w-0 lp-display text-lg"
                style={{ color: 'var(--lp-header-text)' }}
              >
                Sua marca
              </span>
              <span
                className={[
                  'lp-btn lp-btn-header-cta shrink-0 pointer-events-none select-none',
                  previewHeaderCtaAnimClass,
                ]
                  .filter(Boolean)
                  .join(' ')}
              >
                Agendar
              </span>
            </div>
          </div>

          <div
            className="rounded-2xl p-4 border border-outline-variant/40 flex flex-wrap items-center gap-3"
            style={{ background: previewPalette.surface, color: previewPalette.onSurface }}
          >
            <span
              className="w-9 h-9 rounded-lg shrink-0"
              style={{ background: previewPalette.primary }}
              aria-hidden
            />
            <button
              type="button"
              className="px-4 py-2 rounded-full text-sm font-semibold cursor-default"
              style={{ background: 'var(--lp-btn-primary)', color: '#fff' }}
            >
              Botão do site
            </button>
            <span
              className="px-3 py-1 rounded-full text-xs font-bold"
              style={{
                color: previewPalette.primary,
                background: `color-mix(in srgb, ${previewPalette.primary} 12%, transparent)`,
              }}
            >
              Destaque
            </span>
          </div>
        </div>
      </section>
    </div>
  )
}
