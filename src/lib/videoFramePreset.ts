import type { CSSProperties } from 'react'

/** Preset escolhido no painel — define proporção na LP. Upload pode inferir o mais próximo. */
export const LANDING_VIDEO_FRAME_PRESETS = ['16:9', '4:3', '9:16', '1:1', '21:9'] as const

export type LandingVideoFramePreset = (typeof LANDING_VIDEO_FRAME_PRESETS)[number]

const PRESET_DIMS: Record<LandingVideoFramePreset, { w: number; h: number }> = {
  '16:9': { w: 16, h: 9 },
  '4:3': { w: 4, h: 3 },
  '9:16': { w: 9, h: 16 },
  '1:1': { w: 1, h: 1 },
  '21:9': { w: 21, h: 9 },
}

export function isLandingVideoFramePreset(s: string): s is LandingVideoFramePreset {
  return (LANDING_VIDEO_FRAME_PRESETS as readonly string[]).includes(s)
}

export function normalizeLandingVideoFramePreset(raw: unknown): LandingVideoFramePreset {
  if (typeof raw === 'string') {
    if (raw === 'auto') return '16:9'
    if (isLandingVideoFramePreset(raw)) return raw
  }
  return '16:9'
}

/** Compara proporção do arquivo com os presets e devolve o mais próximo (upload/URL no painel). */
export function inferVideoFramePresetFromDimensions(width: number, height: number): LandingVideoFramePreset {
  if (!width || !height || width <= 0 || height <= 0) return '16:9'
  const r = width / height
  let best: LandingVideoFramePreset = '16:9'
  let bestScore = Infinity
  for (const key of LANDING_VIDEO_FRAME_PRESETS) {
    const { w, h } = PRESET_DIMS[key]
    const target = w / h
    const score = Math.abs(Math.log(r / target))
    if (score < bestScore) {
      bestScore = score
      best = key
    }
  }
  return best
}

/** Rótulos curtos para o painel. */
export const LANDING_VIDEO_FRAME_LABELS: Record<LandingVideoFramePreset, string> = {
  '16:9': '16:9 · widescreen',
  '4:3': '4:3 · clássico',
  '9:16': '9:16 · vertical',
  '1:1': '1:1 · quadrado',
  '21:9': '21:9 · ultrawide',
}

const MAX_H = 'min(70vh, 720px)'

/** Limita altura na viewport e largura ao espaço útil (evita vídeo maior que a tela). */
export function videoShellStyle(preset: LandingVideoFramePreset): CSSProperties {
  const { w, h } = PRESET_DIMS[preset]
  const r = w / h
  /**
   * Largura intrínseca em `calc` (sem `min(100%,…)`) evita ciclo com `%` no pai em shrink-to-fit
   * (carrossel `.lp-gallery-item--video` → largura 0 nos logs). `maxWidth: 100%` limita à faixa útil.
   */
  const intrinsicW = `calc(${MAX_H} * ${r})`
  return {
    aspectRatio: `${w} / ${h}`,
    maxHeight: MAX_H,
    width: intrinsicW,
    maxWidth: '100%',
    boxSizing: 'border-box',
    marginLeft: 'auto',
    marginRight: 'auto',
  }
}
