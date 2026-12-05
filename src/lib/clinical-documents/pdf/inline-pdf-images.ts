import 'server-only'

import { isPublicBucket, mediaSignatureOk, readMediaFile } from '@/lib/db/pg-storage'

/*
 * Imagens do PDF viram data URI no servidor, a partir de uma allowlist mínima:
 * - `/api/media/<bucket>/<path>` (storage local via KLIEEN_DATA_DIR): lido do disco,
 *   nunca pela rede; bucket público ou URL assinada válida. Preferido no sandbox.
 * - Legado opcional: path público `business-assets` em host de `SUPABASE_URL` se
 *   ainda houver URL antiga no HTML — não é o default do ensaio Coolify.
 * Qualquer outro `src` (IP privado, metadata, file:, host externo) é removido.
 */

const MAX_IMAGE_BYTES = 5 * 1024 * 1024
const MAX_TOTAL_INLINE_LENGTH = 24 * 1024 * 1024
const REMOTE_FETCH_TIMEOUT_MS = 5_000
const IMAGE_MIME = /^image\/(png|jpeg|gif|webp|avif|svg\+xml)$/
const DATA_IMAGE_URI = /^data:image\/(png|jpeg|gif|webp|avif|svg\+xml)[;,]/i
const LOCAL_MEDIA_PREFIX = '/api/media/'
const SUPABASE_PUBLIC_PREFIX = '/storage/v1/object/public/business-assets/'
const MIME_BY_EXTENSION: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  gif: 'image/gif',
  webp: 'image/webp',
  avif: 'image/avif',
  svg: 'image/svg+xml',
}

type ImageBytes = { bytes: Buffer; mime: string }

function parseHttpUrl(src: string): URL | null {
  try {
    const url = new URL(src, 'http://pdf.invalid')
    return url.protocol === 'http:' || url.protocol === 'https:' ? url : null
  } catch {
    return null
  }
}

function loadLocalMedia(url: URL): ImageBytes | null {
  const [bucket, ...parts] = url.pathname.slice(LOCAL_MEDIA_PREFIX.length).split('/')
  let objectPath: string
  try {
    objectPath = parts.map(decodeURIComponent).join('/')
  } catch {
    return null
  }
  if (!bucket || !objectPath) return null

  const exp = url.searchParams.get('exp') ?? ''
  const sig = url.searchParams.get('sig') ?? ''
  if (!isPublicBucket(bucket) && !mediaSignatureOk(bucket, objectPath, exp, sig)) return null

  const bytes = readMediaFile(bucket, objectPath)
  if (!bytes) return null
  const declared = readMediaFile(bucket, `${objectPath}.type`)?.toString('utf8').trim().toLowerCase()
  const extension = objectPath.split('.').pop()?.toLowerCase() ?? ''
  return { bytes, mime: declared || MIME_BY_EXTENSION[extension] || '' }
}

function supabasePublicOrigin(): string | null {
  const raw = process.env.SUPABASE_URL?.trim()
  if (!raw) return null
  try {
    return new URL(raw).origin
  } catch {
    return null
  }
}

async function loadSupabasePublic(url: URL): Promise<ImageBytes | null> {
  const response = await fetch(url, {
    redirect: 'error',
    signal: AbortSignal.timeout(REMOTE_FETCH_TIMEOUT_MS),
  })
  if (!response.ok) return null
  if (Number(response.headers.get('content-length') ?? 0) > MAX_IMAGE_BYTES) return null
  const mime = response.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase() ?? ''
  return { bytes: Buffer.from(await response.arrayBuffer()), mime }
}

async function loadAllowedImage(src: string): Promise<ImageBytes | null> {
  const url = parseHttpUrl(src)
  if (!url) return null
  if (url.pathname.startsWith(LOCAL_MEDIA_PREFIX)) return loadLocalMedia(url)

  const origin = supabasePublicOrigin()
  if (origin && url.origin === origin && url.pathname.startsWith(SUPABASE_PUBLIC_PREFIX)) {
    // Reconstrói a partir da origem confiável (descarta credenciais/host do HTML).
    return loadSupabasePublic(new URL(`${url.pathname}${url.search}`, origin))
  }
  return null
}

/** `src` de imagem → data URI (allowlist) ou `null` para remover. */
export async function resolvePdfImageSrc(src: string): Promise<string | null> {
  const trimmed = src.trim()
  if (!trimmed) return null
  if (trimmed.toLowerCase().startsWith('data:')) return DATA_IMAGE_URI.test(trimmed) ? trimmed : null

  const image = await loadAllowedImage(trimmed).catch(() => null)
  if (!image || !IMAGE_MIME.test(image.mime) || image.bytes.length > MAX_IMAGE_BYTES) return null
  return `data:${image.mime};base64,${image.bytes.toString('base64')}`
}

/** Troca cada `<img src>` por data URI; o que não passa na allowlist perde o `src`. */
export async function inlinePdfImages(root: Element): Promise<void> {
  const cache = new Map<string, Promise<string | null>>()
  let totalLength = 0

  for (const img of Array.from(root.querySelectorAll('img'))) {
    const src = img.getAttribute('src') ?? ''
    if (!cache.has(src)) cache.set(src, resolvePdfImageSrc(src))
    const resolved = await cache.get(src)!
    if (resolved && totalLength + resolved.length <= MAX_TOTAL_INLINE_LENGTH) {
      totalLength += resolved.length
      img.setAttribute('src', resolved)
    } else {
      img.removeAttribute('src')
    }
  }
}
