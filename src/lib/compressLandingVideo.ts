/**
 * Otimização de vídeo no navegador (canvas + MediaRecorder).
 * Reduz resolução (borda máxima) e bitrate antes do upload da landing.
 */

export const LANDING_VIDEO_MAX_INPUT_BYTES = 30 * 1024 * 1024
export const LANDING_VIDEO_MAX_EDGE_PX = 1280
export const LANDING_VIDEO_MAX_DURATION_SEC = 300

const LOAD_TIMEOUT_MS = 25_000
const RECORD_STOP_DELAY_MS = 350

export function isLandingVideoFile(file: File): boolean {
  const t = file.type.toLowerCase()
  if (t === 'video/mp4' || t === 'video/webm' || t === 'video/quicktime') return true
  const name = file.name.toLowerCase()
  return /\.(mp4|webm|mov|m4v)$/.test(name)
}

function pickRecorderMimeType(): string | null {
  if (typeof MediaRecorder === 'undefined') return null
  const candidates = [
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
    'video/mp4',
  ]
  for (const mime of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return mime
  }
  return null
}

function outputExtensionForMime(mimeType: string): string {
  return mimeType.includes('mp4') ? 'mp4' : 'webm'
}

function outputTypeForMime(mimeType: string): string {
  const ext = outputExtensionForMime(mimeType)
  return ext === 'mp4' ? 'video/mp4' : 'video/webm'
}

function bitrateForInputBytes(sizeBytes: number): { video: number; audio: number } {
  if (sizeBytes > 22 * 1024 * 1024) return { video: 1_100_000, audio: 80_000 }
  if (sizeBytes > 12 * 1024 * 1024) return { video: 1_600_000, audio: 96_000 }
  return { video: 2_200_000, audio: 96_000 }
}

function waitVideoEvent(video: HTMLVideoElement, event: 'loadedmetadata' | 'ended'): Promise<void> {
  return new Promise((resolve, reject) => {
    const t = window.setTimeout(() => {
      cleanup()
      reject(new Error('Tempo esgotado ao processar o vídeo.'))
    }, LOAD_TIMEOUT_MS)
    const cleanup = () => {
      clearTimeout(t)
      video.removeEventListener(event, onOk)
      video.removeEventListener('error', onErr)
    }
    const onOk = () => {
      cleanup()
      resolve()
    }
    const onErr = () => {
      cleanup()
      reject(new Error('Falha ao ler o vídeo.'))
    }
    video.addEventListener(event, onOk, { once: true })
    video.addEventListener('error', onErr, { once: true })
  })
}

async function transcodeViaCanvas(
  file: File,
  mimeType: string,
  maxEdgePx: number,
  onProgress?: (ratio: number) => void,
): Promise<File> {
  const objectUrl = URL.createObjectURL(file)
  const video = document.createElement('video')
  video.preload = 'auto'
  video.playsInline = true
  video.muted = true
  video.src = objectUrl

  try {
    await waitVideoEvent(video, 'loadedmetadata')

    const duration = video.duration
    if (Number.isFinite(duration) && duration > LANDING_VIDEO_MAX_DURATION_SEC) {
      throw new Error(
        `Vídeo muito longo (máx. ${Math.floor(LANDING_VIDEO_MAX_DURATION_SEC / 60)} min).`,
      )
    }

    const vw = video.videoWidth
    const vh = video.videoHeight
    if (!vw || !vh) throw new Error('Não foi possível ler as dimensões do vídeo.')

    const scale = Math.min(1, maxEdgePx / Math.max(vw, vh))
    const cw = Math.max(1, Math.round(vw * scale))
    const ch = Math.max(1, Math.round(vh * scale))

    const canvas = document.createElement('canvas')
    canvas.width = cw
    canvas.height = ch
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('Falha ao preparar compressão.')

    const fps = 24
    const canvasStream = canvas.captureStream(fps)

    let audioTracks: MediaStreamTrack[] = []
    try {
      const capture = (
        video as HTMLVideoElement & { captureStream?: () => MediaStream }
      ).captureStream?.()
      audioTracks = capture?.getAudioTracks() ?? []
    } catch {
      audioTracks = []
    }

    const outStream = new MediaStream([
      ...canvasStream.getVideoTracks(),
      ...audioTracks,
    ])

    const { video: videoBps, audio: audioBps } = bitrateForInputBytes(file.size)
    const recorder = new MediaRecorder(outStream, {
      mimeType,
      videoBitsPerSecond: videoBps,
      audioBitsPerSecond: audioBps,
    })

    const chunks: Blob[] = []
    recorder.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data)
    }

    const blobPromise = new Promise<Blob>((resolve, reject) => {
      recorder.onstop = () => {
        const type = outputTypeForMime(mimeType)
        resolve(new Blob(chunks, { type }))
      }
      recorder.onerror = () => reject(new Error('Falha ao comprimir o vídeo.'))
    })

    let drawing = true
    const draw = () => {
      if (!drawing) return
      ctx.drawImage(video, 0, 0, cw, ch)
      if (!video.ended && !video.paused) {
        if (Number.isFinite(duration) && duration > 0) {
          onProgress?.(Math.min(1, video.currentTime / duration))
        }
        requestAnimationFrame(draw)
      }
    }

    recorder.start(200)
    await video.play()
    requestAnimationFrame(draw)

    await waitVideoEvent(video, 'ended')
    drawing = false
    ctx.drawImage(video, 0, 0, cw, ch)
    onProgress?.(1)

    await new Promise((r) => window.setTimeout(r, RECORD_STOP_DELAY_MS))
    if (recorder.state !== 'inactive') recorder.stop()

    const blob = await blobPromise
    if (!blob.size) throw new Error('Compressão não gerou arquivo.')

    const ext = outputExtensionForMime(mimeType)
    const base = file.name.replace(/\.[^.]+$/, '') || 'video'
    return new File([blob], `${base}.${ext}`, { type: blob.type })
  } finally {
    URL.revokeObjectURL(objectUrl)
    video.pause()
    video.removeAttribute('src')
    video.load()
  }
}

export type CompressLandingVideoOptions = {
  maxEdgePx?: number
  onProgress?: (ratio: number) => void
}

/**
 * Tenta comprimir o vídeo. Se não houver suporte, falhar ou o resultado for maior, devolve o original.
 */
export async function compressLandingVideoFile(
  file: File,
  options?: CompressLandingVideoOptions,
): Promise<File> {
  if (typeof document === 'undefined') return file
  if (!isLandingVideoFile(file)) return file

  const mimeType = pickRecorderMimeType()
  if (!mimeType) return file

  const maxEdge = options?.maxEdgePx ?? LANDING_VIDEO_MAX_EDGE_PX

  try {
    const compressed = await transcodeViaCanvas(file, mimeType, maxEdge, options?.onProgress)
    if (compressed.size > 0 && compressed.size < file.size * 0.98) {
      return compressed
    }
    return file
  } catch (e) {
    if (e instanceof Error && e.message.includes('muito longo')) throw e
    return file
  }
}
