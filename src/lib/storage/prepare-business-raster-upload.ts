'use client'

import {
  compressRasterToWebpWithAttempts,
  isLandingRasterFile,
  type WebpCompressAttempt,
} from '@/lib/compressImage'

export type BusinessRasterPreset = 'avatar' | 'banner' | 'cover' | 'service' | 'logo'

type PresetConfig = {
  attempts: WebpCompressAttempt[]
  maxInputBytes: number
  maxOutputBytes: number
}

/** Presets para fotos em business-assets (perfil, serviços, unidades, logos raster). */
const PRESET_CONFIG: Record<BusinessRasterPreset, PresetConfig> = {
  avatar: {
    maxInputBytes: 5 * 1024 * 1024,
    maxOutputBytes: 350 * 1024,
    attempts: [
      { maxPx: 800, quality: 0.72 },
      { maxPx: 800, quality: 0.58 },
      { maxPx: 640, quality: 0.5 },
      { maxPx: 512, quality: 0.42 },
    ],
  },
  banner: {
    maxInputBytes: 5 * 1024 * 1024,
    maxOutputBytes: 900 * 1024,
    attempts: [
      { maxPx: 1600, quality: 0.68 },
      { maxPx: 1600, quality: 0.55 },
      { maxPx: 1280, quality: 0.48 },
      { maxPx: 1024, quality: 0.4 },
    ],
  },
  cover: {
    maxInputBytes: 5 * 1024 * 1024,
    maxOutputBytes: 1024 * 1024,
    attempts: [
      { maxPx: 1600, quality: 0.7 },
      { maxPx: 1600, quality: 0.58 },
      { maxPx: 1280, quality: 0.48 },
      { maxPx: 1024, quality: 0.4 },
      { maxPx: 800, quality: 0.34 },
    ],
  },
  service: {
    maxInputBytes: 12 * 1024 * 1024,
    maxOutputBytes: 1 * 1024 * 1024,
    attempts: [
      { maxPx: 1200, quality: 0.7 },
      { maxPx: 1200, quality: 0.56 },
      { maxPx: 960, quality: 0.48 },
      { maxPx: 800, quality: 0.4 },
    ],
  },
  logo: {
    maxInputBytes: 8 * 1024 * 1024,
    maxOutputBytes: 500 * 1024,
    attempts: [
      { maxPx: 1024, quality: 0.82 },
      { maxPx: 1024, quality: 0.68 },
      { maxPx: 800, quality: 0.58 },
      { maxPx: 640, quality: 0.5 },
    ],
  },
}

export const BUSINESS_RASTER_CONTENT_TYPE = 'image/webp'
export const BUSINESS_RASTER_EXTENSION = 'webp'

export async function prepareBusinessRasterUpload(
  file: File,
  preset: BusinessRasterPreset,
): Promise<{ ok: true; file: File } | { ok: false; error: string }> {
  const cfg = PRESET_CONFIG[preset]

  if (!isLandingRasterFile(file)) {
    return { ok: false, error: 'Envie PNG, JPG ou WebP.' }
  }

  if (file.size > cfg.maxInputBytes) {
    const mb = Math.round(cfg.maxInputBytes / (1024 * 1024))
    return { ok: false, error: `Arquivo excede o limite de ${mb} MB.` }
  }

  try {
    const optimized = await compressRasterToWebpWithAttempts(file, cfg.attempts, {
      maxOutputBytes: cfg.maxOutputBytes,
    })
    return { ok: true, file: optimized }
  } catch (e) {
    return {
      ok: false,
      error: e instanceof Error ? e.message : 'Não foi possível otimizar a imagem.',
    }
  }
}
