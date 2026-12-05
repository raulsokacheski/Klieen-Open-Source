/**
 * Compresses an image File client-side via Canvas.
 * Resizes to at most `maxPx` on the longest side, then encodes as JPEG at
 * `quality`. If the compressed output is larger than the original the original
 * file is returned unchanged.
 */
export async function compressImage(
  file: File,
  maxPx = 1200,
  quality = 0.82,
): Promise<File> {
  return new Promise((resolve) => {
    const blobUrl = URL.createObjectURL(file)
    const img = new Image()

    img.onload = () => {
      URL.revokeObjectURL(blobUrl)
      const scale = Math.min(1, maxPx / Math.max(img.width, img.height))
      const w = Math.round(img.width * scale)
      const h = Math.round(img.height * scale)

      const canvas = document.createElement('canvas')
      canvas.width = w
      canvas.height = h
      const ctx = canvas.getContext('2d')!
      ctx.drawImage(img, 0, 0, w, h)

      canvas.toBlob(
        (blob) => {
          if (!blob || blob.size >= file.size) {
            resolve(file)
            return
          }
          resolve(
            new File([blob], file.name.replace(/\.[^.]+$/, '.jpg'), {
              type: 'image/jpeg',
            }),
          )
        },
        'image/jpeg',
        quality,
      )
    }

    img.onerror = () => {
      URL.revokeObjectURL(blobUrl)
      resolve(file)
    }

    img.src = blobUrl
  })
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const blobUrl = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(blobUrl)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(blobUrl)
      reject(new Error('load failed'))
    }
    img.src = blobUrl
  })
}

function rasterToWebpBlob(
  img: HTMLImageElement,
  maxPx: number,
  quality: number,
): Promise<Blob | null> {
  const scale = Math.min(1, maxPx / Math.max(img.width, img.height))
  const w = Math.max(1, Math.round(img.width * scale))
  const h = Math.max(1, Math.round(img.height * scale))

  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(img, 0, 0, w, h)

  return new Promise(resolve => {
    canvas.toBlob(blob => resolve(blob), 'image/webp', quality)
  })
}

export type WebpCompressAttempt = { maxPx: number; quality: number }

/** Fichas / prontuário: várias passagens WebP — sempre o menor arquivo. */
const PRONTUARIO_WEBP_ATTEMPTS: WebpCompressAttempt[] = [
  { maxPx: 1600, quality: 0.74 },
  { maxPx: 1600, quality: 0.6 },
  { maxPx: 1600, quality: 0.48 },
  { maxPx: 1280, quality: 0.48 },
  { maxPx: 1280, quality: 0.4 },
  { maxPx: 1024, quality: 0.38 },
  { maxPx: 960, quality: 0.34 },
  { maxPx: 800, quality: 0.32 },
]

/** Landing (galeria, sobre): mesma estratégia das fichas + passagens extras em resoluções maiores. */
const LANDING_WEBP_ATTEMPTS: WebpCompressAttempt[] = [
  { maxPx: 1920, quality: 0.7 },
  { maxPx: 1600, quality: 0.58 },
  ...PRONTUARIO_WEBP_ATTEMPTS,
]

const RASTER_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp'])

export function isLandingRasterMime(mime: string): boolean {
  const m = mime.toLowerCase()
  return m === 'image/jpeg' || m === 'image/png' || m === 'image/webp'
}

export function isLandingRasterFile(file: File): boolean {
  if (isLandingRasterMime(file.type)) return true
  const ext = file.name.split('.').pop()?.toLowerCase()
  return ext != null && RASTER_EXTENSIONS.has(ext)
}

/**
 * Sempre recompacta PNG/JPG/WebP (várias passagens WebP; fica o menor arquivo).
 * Não devolve o original — falha se não conseguir gerar WebP.
 */
async function compressRasterToWebpStrict(
  file: File,
  attempts: WebpCompressAttempt[],
): Promise<File> {
  if (!isLandingRasterFile(file)) {
    throw new Error('Formato não permitido. Use PNG, JPG ou WebP.')
  }

  const baseName = file.name.replace(/\.[^.]+$/, '') || 'imagem'
  const img = await loadImageElement(file)
  let smallest: Blob | null = null

  for (const attempt of attempts) {
    const blob = await rasterToWebpBlob(img, attempt.maxPx, attempt.quality)
    if (blob && (!smallest || blob.size < smallest.size)) {
      smallest = blob
    }
  }

  if (!smallest) {
    throw new Error('Não foi possível otimizar a imagem.')
  }

  return new File([smallest], `${baseName}.webp`, { type: 'image/webp' })
}

/** WebP multi-pass com teto opcional no arquivo final (business-assets, landing, prontuário). */
export async function compressRasterToWebpWithAttempts(
  file: File,
  attempts: WebpCompressAttempt[],
  options?: { maxOutputBytes?: number },
): Promise<File> {
  const result = await compressRasterToWebpStrict(file, attempts)
  const maxOut = options?.maxOutputBytes
  if (maxOut != null && result.size > maxOut) {
    const label =
      maxOut >= 1024 * 1024
        ? `${Math.round(maxOut / (1024 * 1024))} MB`
        : `${Math.round(maxOut / 1024)} KB`
    throw new Error(`Imagem muito grande após otimização (máx. ${label}).`)
  }
  return result
}

/** Galeria / seção Sobre da LP: sempre WebP otimizado (igual fichas). */
export async function compressLandingImageToWebp(file: File): Promise<File> {
  return compressRasterToWebpWithAttempts(file, LANDING_WEBP_ATTEMPTS)
}

/** Prontuário: sempre recompacta PNG/JPG/WebP ao máximo. */
export async function compressProntuarioImageToWebp(file: File): Promise<File> {
  return compressRasterToWebpWithAttempts(file, PRONTUARIO_WEBP_ATTEMPTS)
}
