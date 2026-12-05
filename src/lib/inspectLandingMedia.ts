'use client'

import { formatMediaSize } from '@/lib/formatMediaSize'

export type LandingMediaInspection = {
  name: string
  extension: string
  sizeBytes: number | null
  sizeLabel: string
  width: number | null
  height: number | null
  resolutionLabel: string
  mime: string | null
  durationSec: number | null
}

function extensionFromName(name: string): string {
  const m = name.match(/\.([a-z0-9]+)(?:\?|#|$)/i)
  return m ? m[1].toLowerCase() : '—'
}

function nameFromUrl(url: string): string {
  try {
    const path = new URL(url).pathname
    const base = path.split('/').pop() ?? 'arquivo'
    return decodeURIComponent(base) || 'arquivo'
  } catch {
    return 'arquivo'
  }
}

async function headContentLength(url: string): Promise<number | null> {
  try {
    const res = await fetch(url, { method: 'HEAD', mode: 'cors', credentials: 'omit' })
    const raw = res.headers.get('content-length')
    if (!raw) return null
    const n = Number.parseInt(raw, 10)
    return Number.isFinite(n) ? n : null
  } catch {
    return null
  }
}

function loadImageDimensions(url: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight })
    img.onerror = () => reject(new Error('dim'))
    img.crossOrigin = 'anonymous'
    img.src = url
  })
}

function loadVideoMetadata(url: string): Promise<{
  width: number
  height: number
  durationSec: number
}> {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video')
    video.preload = 'metadata'
    video.onloadedmetadata = () => {
      resolve({
        width: video.videoWidth,
        height: video.videoHeight,
        durationSec: Number.isFinite(video.duration) ? video.duration : 0,
      })
    }
    video.onerror = () => reject(new Error('meta'))
    video.crossOrigin = 'anonymous'
    video.src = url
  })
}

function buildInspection(partial: {
  name: string
  sizeBytes: number | null
  width: number | null
  height: number | null
  mime: string | null
  durationSec?: number | null
}): LandingMediaInspection {
  const name = partial.name
  const extension = extensionFromName(name)
  const width = partial.width
  const height = partial.height
  const resolutionLabel =
    width != null && height != null && width > 0 && height > 0
      ? `${width} × ${height} px`
      : '—'

  return {
    name,
    extension,
    sizeBytes: partial.sizeBytes,
    sizeLabel: formatMediaSize(partial.sizeBytes),
    width,
    height,
    resolutionLabel,
    mime: partial.mime,
    durationSec: partial.durationSec ?? null,
  }
}

export async function inspectImageFile(file: File): Promise<LandingMediaInspection> {
  const blobUrl = URL.createObjectURL(file)
  try {
    const { width, height } = await loadImageDimensions(blobUrl)
    return buildInspection({
      name: file.name,
      sizeBytes: file.size,
      width,
      height,
      mime: file.type || null,
    })
  } finally {
    URL.revokeObjectURL(blobUrl)
  }
}

export async function inspectImageUrl(
  url: string,
  fallbackName?: string,
): Promise<LandingMediaInspection> {
  const name = fallbackName ?? nameFromUrl(url)
  const [sizeBytes, dims] = await Promise.all([
    headContentLength(url),
    loadImageDimensions(url).catch(() => ({ width: null, height: null })),
  ])

  return buildInspection({
    name,
    sizeBytes,
    width: dims.width,
    height: dims.height,
    mime: null,
  })
}

export async function inspectVideoFile(file: File): Promise<LandingMediaInspection> {
  const blobUrl = URL.createObjectURL(file)
  try {
    const meta = await loadVideoMetadata(blobUrl)
    return buildInspection({
      name: file.name,
      sizeBytes: file.size,
      width: meta.width,
      height: meta.height,
      mime: file.type || null,
      durationSec: meta.durationSec,
    })
  } finally {
    URL.revokeObjectURL(blobUrl)
  }
}

export async function inspectVideoUrl(
  url: string,
  fallbackName?: string,
): Promise<LandingMediaInspection> {
  const name = fallbackName ?? nameFromUrl(url)
  const [sizeBytes, meta] = await Promise.all([
    headContentLength(url),
    loadVideoMetadata(url).catch(() => null),
  ])

  return buildInspection({
    name,
    sizeBytes,
    width: meta?.width ?? null,
    height: meta?.height ?? null,
    mime: null,
    durationSec: meta?.durationSec ?? null,
  })
}
