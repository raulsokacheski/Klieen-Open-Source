/**
 * Landing-page palette presets and color helpers.
 *
 * Pure functions only — safe to import in both Server Components
 * and Client Components.
 */

import type { CSSProperties } from 'react'

export type LandingPaletteId =
  | 'teal'
  | 'musgo'
  | 'vermelho'
  | 'dark'
  | 'bege'
  | 'azul-marinho'
  | 'lavanda'
  | 'coral'
  | 'grafite'
  | 'floresta'
  | 'rosa-po'
  | 'indigo'

export interface LandingPalette {
  id: LandingPaletteId
  label: string
  /** Brand primary (buttons, accents, CTAs). */
  primary: string
  /** Slightly darker primary for hovers. */
  primaryDark: string
  /** Soft accent (badges, highlights, secondary CTAs). */
  accent: string
  /** Page background. */
  surface: string
  /** Card / fieldset background. */
  surfaceAlt: string
  /** Default text color. */
  onSurface: string
  /** Muted / supporting text. */
  muted: string
}

/**
 * The presets available in the Landing page configuration.
 * Hexes are static; `derivePalette` produces the runtime palette
 * (with optional custom primary color override).
 */
export const LANDING_PALETTES: Record<LandingPaletteId, LandingPalette> = {
  teal: {
    id: 'teal',
    label: 'Teal (KLIEEN)',
    primary: '#005061',
    primaryDark: '#003d4f',
    accent: '#8bd1e8',
    surface: '#f3fafb',
    surfaceAlt: '#ffffff',
    onSurface: '#0c2027',
    muted: '#5b6f76',
  },
  musgo: {
    id: 'musgo',
    label: 'Verde-musgo',
    primary: '#8d9f94',
    primaryDark: '#6f8079',
    accent: '#bad875',
    surface: '#f7f8f5',
    surfaceAlt: '#ffffff',
    onSurface: '#1f2a23',
    muted: '#5e6e64',
  },
  vermelho: {
    id: 'vermelho',
    label: 'Vermelho clássico',
    primary: '#ed2c33',
    primaryDark: '#c11f25',
    accent: '#f7bbbc',
    surface: '#fbf6f6',
    surfaceAlt: '#ffffff',
    onSurface: '#1f1212',
    muted: '#7a5f5f',
  },
  dark: {
    id: 'dark',
    label: 'Dark gold',
    primary: '#e8c98b',
    primaryDark: '#c9a55c',
    accent: '#f3e7c6',
    surface: '#121212',
    surfaceAlt: '#1c1c1c',
    onSurface: '#f3f3f3',
    muted: '#9a9a9a',
  },
  bege: {
    id: 'bege',
    label: 'Bege / Areia',
    primary: '#a98668',
    primaryDark: '#82664f',
    accent: '#e6d3bb',
    surface: '#faf6f1',
    surfaceAlt: '#ffffff',
    onSurface: '#2b2218',
    muted: '#6e5c48',
  },
  'azul-marinho': {
    id: 'azul-marinho',
    label: 'Azul-marinho',
    primary: '#1e3a5f',
    primaryDark: '#142844',
    accent: '#a8c3df',
    surface: '#f5f8fc',
    surfaceAlt: '#ffffff',
    onSurface: '#0e1c2c',
    muted: '#516275',
  },
  lavanda: {
    id: 'lavanda',
    label: 'Lavanda',
    primary: '#6b5b95',
    primaryDark: '#534672',
    accent: '#d4c4e8',
    surface: '#f8f6fc',
    surfaceAlt: '#ffffff',
    onSurface: '#1f1a2e',
    muted: '#6b6578',
  },
  coral: {
    id: 'coral',
    label: 'Coral',
    primary: '#e07a5f',
    primaryDark: '#b85c44',
    accent: '#f5d0c5',
    surface: '#fdf8f6',
    surfaceAlt: '#ffffff',
    onSurface: '#2c1810',
    muted: '#8a6a5c',
  },
  grafite: {
    id: 'grafite',
    label: 'Grafite',
    primary: '#4a5568',
    primaryDark: '#2d3748',
    accent: '#cbd5e0',
    surface: '#f7fafc',
    surfaceAlt: '#ffffff',
    onSurface: '#1a202c',
    muted: '#718096',
  },
  floresta: {
    id: 'floresta',
    label: 'Floresta',
    primary: '#2f5233',
    primaryDark: '#1e351f',
    accent: '#a3c9a8',
    surface: '#f4faf4',
    surfaceAlt: '#ffffff',
    onSurface: '#142016',
    muted: '#5a6b5c',
  },
  'rosa-po': {
    id: 'rosa-po',
    label: 'Rosa pó',
    primary: '#c77b8b',
    primaryDark: '#a35d6d',
    accent: '#f0d6dc',
    surface: '#fdf6f8',
    surfaceAlt: '#ffffff',
    onSurface: '#2a151c',
    muted: '#85656f',
  },
  indigo: {
    id: 'indigo',
    label: 'Índigo',
    primary: '#4338ca',
    primaryDark: '#3730a3',
    accent: '#c7d2fe',
    surface: '#f5f7ff',
    surfaceAlt: '#ffffff',
    onSurface: '#1e1b4b',
    muted: '#6366a8',
  },
}

export const LANDING_PALETTE_LIST: LandingPalette[] = Object.values(LANDING_PALETTES)


// ── Hex / HSL helpers ────────────────────────────────────────────────────────

const HEX_RE = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i

export function isValidHex(value: string | null | undefined): value is string {
  return typeof value === 'string' && HEX_RE.test(value.trim())
}

export function normalizeHex(value: string): string {
  const v = value.trim().toLowerCase()
  if (v.length === 4) {
    return `#${v[1]}${v[1]}${v[2]}${v[2]}${v[3]}${v[3]}`
  }
  return v
}

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  const v = normalizeHex(hex).slice(1)
  return {
    r: parseInt(v.slice(0, 2), 16),
    g: parseInt(v.slice(2, 4), 16),
    b: parseInt(v.slice(4, 6), 16),
  }
}

function rgbToHex(r: number, g: number, b: number): string {
  const c = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0')
  return `#${c(r)}${c(g)}${c(b)}`
}

interface HSL { h: number; s: number; l: number }

function rgbToHsl(r: number, g: number, b: number): HSL {
  const rn = r / 255
  const gn = g / 255
  const bn = b / 255
  const max = Math.max(rn, gn, bn)
  const min = Math.min(rn, gn, bn)
  let h = 0
  let s = 0
  const l = (max + min) / 2

  if (max !== min) {
    const d = max - min
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min)
    switch (max) {
      case rn: h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60; break
      case gn: h = ((bn - rn) / d + 2) * 60; break
      default: h = ((rn - gn) / d + 4) * 60
    }
  }
  return { h, s, l }
}

function hslToRgb({ h, s, l }: HSL): { r: number; g: number; b: number } {
  if (s === 0) {
    const v = l * 255
    return { r: v, g: v, b: v }
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s
  const p = 2 * l - q
  const hk = (h % 360) / 360

  const t = (n: number) => {
    let v = n
    if (v < 0) v += 1
    if (v > 1) v -= 1
    if (v < 1 / 6) return p + (q - p) * 6 * v
    if (v < 1 / 2) return q
    if (v < 2 / 3) return p + (q - p) * (2 / 3 - v) * 6
    return p
  }

  return {
    r: t(hk + 1 / 3) * 255,
    g: t(hk) * 255,
    b: t(hk - 1 / 3) * 255,
  }
}

function adjustHsl(hex: string, deltaH: number, deltaS: number, deltaL: number): string {
  const { r, g, b } = hexToRgb(hex)
  const hsl = rgbToHsl(r, g, b)
  const next: HSL = {
    h: (hsl.h + deltaH + 360) % 360,
    s: Math.max(0, Math.min(1, hsl.s + deltaS)),
    l: Math.max(0, Math.min(1, hsl.l + deltaL)),
  }
  const rgb = hslToRgb(next)
  return rgbToHex(rgb.r, rgb.g, rgb.b)
}


// ── Public API ───────────────────────────────────────────────────────────────

/**
 * Returns the runtime palette to apply to the Landing template.
 *
 * - When `customPrimaryHex` is provided and valid, the primary color is replaced
 *   and `primaryDark` / `accent` are recomputed from it (preserving surfaces).
 * - Otherwise, the preset palette is returned untouched.
 */
export function derivePalette(
  presetId: LandingPaletteId | string | null | undefined,
  customPrimaryHex?: string | null,
): LandingPalette {
  const safePreset =
    presetId && presetId in LANDING_PALETTES
      ? (presetId as LandingPaletteId)
      : 'teal'
  const base = LANDING_PALETTES[safePreset]

  if (!isValidHex(customPrimaryHex)) return base

  const primary = normalizeHex(customPrimaryHex)
  const primaryDark = adjustHsl(primary, 0, 0, -0.1)
  const accent = adjustHsl(primary, 0, -0.2, 0.25)

  return {
    ...base,
    primary,
    primaryDark,
    accent,
  }
}

/** Campos opcionais em `business_landing_settings` para sobrescrever cores da LP. */
export type LandingCssColorOverrides = {
  lp_button_primary_hex?: string | null
  lp_header_bg_hex?: string | null
  lp_header_text_hex?: string | null
  lp_header_cta_bg_hex?: string | null
  lp_header_cta_text_hex?: string | null
}

function optionalNormalizedHex(value: string | null | undefined): string | null {
  if (value == null || typeof value !== 'string') return null
  const t = value.trim()
  if (t === '' || !isValidHex(t)) return null
  return normalizeHex(t)
}

/**
 * Variáveis CSS da landing: paleta base + tokens de botão (corpo) e header.
 * Use na raiz `.lp-root` junto com `derivePalette`.
 */
export function buildLandingCssVars(
  p: LandingPalette,
  overrides?: LandingCssColorOverrides | null,
): CSSProperties {
  const o = overrides ?? undefined

  const btnOverride = optionalNormalizedHex(o?.lp_button_primary_hex ?? null)
  const btnPrimary = btnOverride ?? p.primary
  const btnPrimaryDark =
    btnOverride != null ? adjustHsl(btnPrimary, 0, 0, -0.1) : p.primaryDark

  const headerBg = optionalNormalizedHex(o?.lp_header_bg_hex ?? null) ?? p.surface
  const headerText = optionalNormalizedHex(o?.lp_header_text_hex ?? null) ?? p.onSurface
  const headerCtaBg = optionalNormalizedHex(o?.lp_header_cta_bg_hex ?? null) ?? p.primary
  const headerCtaBgHover = adjustHsl(headerCtaBg, 0, 0, -0.1)
  const headerCtaText = optionalNormalizedHex(o?.lp_header_cta_text_hex ?? null) ?? '#ffffff'

  return {
    ['--lp-primary' as string]: p.primary,
    ['--lp-primary-dark' as string]: p.primaryDark,
    ['--lp-accent' as string]: p.accent,
    ['--lp-surface' as string]: p.surface,
    ['--lp-surface-alt' as string]: p.surfaceAlt,
    ['--lp-on-surface' as string]: p.onSurface,
    ['--lp-muted' as string]: p.muted,

    ['--lp-btn-primary' as string]: btnPrimary,
    ['--lp-btn-primary-dark' as string]: btnPrimaryDark,

    ['--lp-header-bg' as string]: headerBg,
    ['--lp-header-text' as string]: headerText,
    ['--lp-header-cta-bg' as string]: headerCtaBg,
    ['--lp-header-cta-bg-hover' as string]: headerCtaBgHover,
    ['--lp-header-cta-text' as string]: headerCtaText,
  } as CSSProperties
}

/** Alias de `buildLandingCssVars(palette, null)`. */
export function paletteToCssVars(p: LandingPalette): CSSProperties {
  return buildLandingCssVars(p, null)
}
