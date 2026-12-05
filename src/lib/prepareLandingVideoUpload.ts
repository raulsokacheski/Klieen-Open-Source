import {
  compressLandingVideoFile,
  isLandingVideoFile,
  LANDING_VIDEO_MAX_INPUT_BYTES,
} from '@/lib/compressLandingVideo'

export async function prepareLandingVideoUploadFile(
  source: File,
  onProgress?: (ratio: number) => void,
): Promise<{ ok: true; file: File } | { ok: false; error: string }> {
  if (!isLandingVideoFile(source)) {
    return { ok: false, error: 'Envie MP4, WebM ou MOV.' }
  }
  if (source.size > LANDING_VIDEO_MAX_INPUT_BYTES) {
    return { ok: false, error: 'Arquivo muito grande (máx. 30 MB).' }
  }

  let file = source
  try {
    file = await compressLandingVideoFile(source, { onProgress })
  } catch (e) {
    const msg = e instanceof Error ? e.message : ''
    if (msg.includes('muito longo')) return { ok: false, error: msg }
  }

  if (file.size > LANDING_VIDEO_MAX_INPUT_BYTES) {
    return {
      ok: false,
      error:
        'Mesmo após otimizar, o vídeo passa de 30 MB. Use um clipe mais curto ou grave em resolução menor.',
    }
  }

  return { ok: true, file }
}
