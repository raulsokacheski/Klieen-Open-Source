'use client'

const LOAD_TIMEOUT_MS = 15_000
const MAX_POSTER_EDGE = 1280

/** Média de luminância em amostra pequena — quadros de transição costumam ser quase pretos. */
function isCanvasMostlyBlack(ctx: CanvasRenderingContext2D, w: number, h: number): boolean {
  const sw = Math.min(48, w)
  const sh = Math.min(48, h)
  let sum = 0
  let count = 0
  try {
    const img = ctx.getImageData(0, 0, sw, sh)
    const d = img.data
    for (let i = 0; i < d.length; i += 4) {
      const y = d[i]! * 0.299 + d[i + 1]! * 0.587 + d[i + 2]! * 0.114
      sum += y
      count++
    }
  } catch {
    return false
  }
  if (count === 0) return false
  return sum / count < 14
}

function waitEvent(
  el: HTMLVideoElement,
  event: 'loadeddata' | 'seeked',
): Promise<void> {
  return new Promise((resolve, reject) => {
    const t = window.setTimeout(() => {
      cleanup()
      reject(new Error('Tempo esgotado ao gerar a capa do vídeo.'))
    }, LOAD_TIMEOUT_MS)
    const cleanup = () => {
      clearTimeout(t)
      el.removeEventListener(event, onOk)
      el.removeEventListener('error', onErr)
    }
    const onOk = () => {
      cleanup()
      resolve()
    }
    const onErr = () => {
      cleanup()
      reject(new Error('Falha ao ler o vídeo para a capa.'))
    }
    el.addEventListener(event, onOk, { once: true })
    el.addEventListener('error', onErr, { once: true })
  })
}

async function waitNextFrames(): Promise<void> {
  await new Promise<void>((r) => requestAnimationFrame(() => r()))
  await new Promise<void>((r) => requestAnimationFrame(() => r()))
}

function seekCandidates(duration: number): number[] {
  const d = Number.isFinite(duration) && duration > 0 ? duration : 0
  const raw: number[] = []
  if (d <= 0) {
    raw.push(0)
  } else {
    raw.push(
      Math.min(0.35, d * 0.03),
      Math.min(0.75, d * 0.08),
      Math.min(1.25, d * 0.12),
      d * 0.2,
      d * 0.35,
    )
  }
  const seen = new Set<number>()
  const out: number[] = []
  for (const t of raw) {
    const x = d > 0 ? Math.max(0, Math.min(t, d - 0.05)) : 0
    const key = Math.round(x * 1000)
    if (!seen.has(key)) {
      seen.add(key)
      out.push(x)
    }
  }
  return out.length ? out : [0]
}

/**
 * Gera um frame do arquivo de vídeo (JPEG) para usar como `poster` no `<video>`.
 * JPEG é mais compatível como poster que WebP em Safari/WebKit.
 */
export async function captureVideoPosterFromFile(file: File): Promise<Blob | null> {
  if (typeof document === 'undefined') return null
  const objectUrl = URL.createObjectURL(file)
  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true
  video.preload = 'auto'
  try {
    video.src = objectUrl
    await waitEvent(video, 'loadeddata')
    const w0 = video.videoWidth
    const h0 = video.videoHeight
    if (!w0 || !h0) return null

    const duration = video.duration
    const times = seekCandidates(duration)

    let cw = w0
    let ch = h0
    const maxEdge = Math.max(cw, ch)
    if (maxEdge > MAX_POSTER_EDGE) {
      const s = MAX_POSTER_EDGE / maxEdge
      cw = Math.max(1, Math.round(w0 * s))
      ch = Math.max(1, Math.round(h0 * s))
    }

    const canvas = document.createElement('canvas')
    canvas.width = cw
    canvas.height = ch
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return null

    let bestBlob: Blob | null = null

    for (const seekT of times) {
      video.currentTime = seekT
      try {
        await waitEvent(video, 'seeked')
      } catch {
        continue
      }
      await waitNextFrames()
      ctx.drawImage(video, 0, 0, cw, ch)
      const dark = isCanvasMostlyBlack(ctx, cw, ch)
      const blob: Blob | null = await new Promise((resolve) => {
        canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.88)
      })
      if (blob && blob.size > 80) {
        bestBlob = blob
        if (!dark) break
      }
    }

    return bestBlob && bestBlob.size > 0 ? bestBlob : null
  } catch {
    return null
  } finally {
    URL.revokeObjectURL(objectUrl)
    video.removeAttribute('src')
    video.load()
  }
}
