'use client'

import {
  inferVideoFramePresetFromDimensions,
  type LandingVideoFramePreset,
} from '@/lib/videoFramePreset'

function loadVideoDimensions(src: string): Promise<{ w: number; h: number }> {
  return new Promise((resolve, reject) => {
    const v = document.createElement('video')
    v.preload = 'metadata'
    v.muted = true
    v.playsInline = true
    const cleanup = () => {
      v.removeAttribute('src')
      v.load()
    }
    v.onloadedmetadata = () => {
      const w = v.videoWidth
      const h = v.videoHeight
      cleanup()
      if (w > 0 && h > 0) resolve({ w, h })
      else reject(new Error('Dimensões inválidas'))
    }
    v.onerror = () => {
      cleanup()
      reject(new Error('Falha ao ler vídeo'))
    }
    v.src = src
  })
}

/** Metadados do arquivo local antes do upload — sugere o preset mais próximo. */
export async function detectVideoPresetFromFile(file: File): Promise<LandingVideoFramePreset> {
  const url = URL.createObjectURL(file)
  try {
    const { w, h } = await loadVideoDimensions(url)
    return inferVideoFramePresetFromDimensions(w, h)
  } finally {
    URL.revokeObjectURL(url)
  }
}

/**
 * URL direta de vídeo (ex.: Supabase). Pode falhar por CORS — use try/catch no caller.
 */
export async function detectVideoPresetFromVideoUrl(src: string): Promise<LandingVideoFramePreset> {
  const { w, h } = await loadVideoDimensions(src)
  return inferVideoFramePresetFromDimensions(w, h)
}