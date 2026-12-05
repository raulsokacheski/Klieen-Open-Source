import { getSignedUploadUrl } from '@/lib/actions/storage'
import { prepareLandingVideoUploadFile } from '@/lib/prepareLandingVideoUpload'

function extensionForFile(file: File): string {
  const name = file.name.split('.').pop()?.toLowerCase()
  if (name === 'mp4' || name === 'webm' || name === 'mov') return name
  if (file.type.includes('webm')) return 'webm'
  if (file.type.includes('quicktime')) return 'mov'
  return 'mp4'
}

/**
 * Otimiza no navegador (quando suportado) e envia ao storage.
 */
export async function uploadOptimizedLandingVideo(
  userId: string,
  slot: string,
  source: File,
  onProgress?: (ratio: number) => void,
): Promise<string> {
  const prepared = await prepareLandingVideoUploadFile(source, onProgress)
  if (!prepared.ok) throw new Error(prepared.error)

  const file = prepared.file
  const ext = extensionForFile(file)
  const path = `${userId}/landing/videos/${slot}-${Date.now()}.${ext}`
  const upload = await getSignedUploadUrl('business-assets', path, { upsert: true })
  if ('error' in upload) throw new Error(upload.error)

  const put = await fetch(upload.signedUrl, {
    method: 'PUT',
    body: file,
    headers: { 'Content-Type': file.type || 'video/mp4' },
  })
  if (!put.ok) throw new Error('Falha no envio do vídeo.')

  return upload.publicUrl
}
