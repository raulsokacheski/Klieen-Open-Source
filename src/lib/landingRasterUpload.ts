import { getSignedUploadUrl } from '@/lib/actions/storage'
import { isLandingRasterFile } from '@/lib/compressImage'
import {
  LANDING_RASTER_MAX_BYTES,
  prepareLandingRasterUploadFile,
} from '@/lib/prepareLandingRasterUpload'

export type LandingRasterFolder = 'gallery' | 'about'

export function assertLandingRasterFile(file: File): void {
  if (!isLandingRasterFile(file)) {
    throw new Error('Envie apenas PNG, JPG ou WebP.')
  }
  if (file.size > LANDING_RASTER_MAX_BYTES) {
    throw new Error('Arquivo excede o limite de 5 MB.')
  }
}

/** Baixa imagem remota (CORS permitido) para otimizar e enviar ao storage. */
export async function fetchRasterFileFromImageUrl(url: string): Promise<File> {
  const res = await fetch(url, { mode: 'cors', credentials: 'omit' })
  if (!res.ok) {
    throw new Error(
      'Não foi possível baixar a imagem deste link. Envie o arquivo ou use uma URL pública com CORS.',
    )
  }

  const blob = await res.blob()
  const type = blob.type.toLowerCase()
  if (!type.startsWith('image/') || type === 'image/svg+xml' || type === 'image/gif') {
    throw new Error('O link deve apontar para PNG, JPG ou WebP.')
  }

  const ext = type.includes('png') ? 'png' : type.includes('webp') ? 'webp' : 'jpg'
  const file = new File([blob], `import.${ext}`, { type: blob.type || `image/${ext}` })
  assertLandingRasterFile(file)
  return file
}

async function uploadWebpFile(
  userId: string,
  folder: LandingRasterFolder,
  file: File,
): Promise<string> {
  const path = `${userId}/landing/${folder}/${Date.now()}.webp`
  const upload = await getSignedUploadUrl('business-assets', path, { upsert: true })
  if ('error' in upload) throw new Error(upload.error)

  const put = await fetch(upload.signedUrl, {
    method: 'PUT',
    body: file,
    headers: { 'Content-Type': 'image/webp' },
  })
  if (!put.ok) throw new Error('Falha no envio da imagem.')

  return upload.publicUrl
}

/**
 * Sempre converte para WebP otimizado (várias passagens, menor tamanho) antes do upload.
 */
export async function uploadOptimizedLandingRaster(
  userId: string,
  folder: LandingRasterFolder,
  source: File,
): Promise<string> {
  const prepared = await prepareLandingRasterUploadFile(source)
  if (!prepared.ok) throw new Error(prepared.error)
  return uploadWebpFile(userId, folder, prepared.file)
}

/** URL remota → download → WebP otimizado → storage. */
export async function uploadOptimizedLandingRasterFromUrl(
  userId: string,
  folder: LandingRasterFolder,
  imageUrl: string,
): Promise<string> {
  const file = await fetchRasterFileFromImageUrl(imageUrl.trim())
  return uploadOptimizedLandingRaster(userId, folder, file)
}
