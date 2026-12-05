'use client'

import { compressLandingImageToWebp, isLandingRasterFile } from '@/lib/compressImage'

export const LANDING_RASTER_MAX_BYTES = 5 * 1024 * 1024

export type PrepareLandingRasterUploadResult =
  | { ok: true; file: File; displayName: string }
  | { ok: false; error: string }

function validateInputSize(fileSize: number): string | null {
  if (!Number.isFinite(fileSize) || fileSize <= 0) {
    return 'Arquivo inválido.'
  }
  if (fileSize > LANDING_RASTER_MAX_BYTES) {
    return 'Arquivo excede o limite de 5 MB.'
  }
  return null
}

function validateOutputSize(fileSize: number): string | null {
  if (fileSize > LANDING_RASTER_MAX_BYTES) {
    return 'Imagem muito grande mesmo após otimização. Use uma foto menor.'
  }
  return null
}

/**
 * Igual às fichas: valida, sempre recompacta ao máximo em WebP (mesmo arquivo pequeno)
 * e exige resultado ≤ 5 MB.
 */
export async function prepareLandingRasterUploadFile(
  file: File,
): Promise<PrepareLandingRasterUploadResult> {
  if (!isLandingRasterFile(file)) {
    return { ok: false, error: 'Envie apenas PNG, JPG ou WebP.' }
  }

  const inputSizeError = validateInputSize(file.size)
  if (inputSizeError) {
    return { ok: false, error: inputSizeError }
  }

  let uploadFile: File
  try {
    uploadFile = await compressLandingImageToWebp(file)
  } catch {
    return { ok: false, error: 'Não foi possível otimizar a imagem.' }
  }

  if (uploadFile.type !== 'image/webp') {
    return { ok: false, error: 'Não foi possível otimizar a imagem.' }
  }

  const outputSizeError = validateOutputSize(uploadFile.size)
  if (outputSizeError) {
    return { ok: false, error: outputSizeError }
  }

  const displayName = file.name.replace(/\.[^.]+$/, '') + '.webp'
  return { ok: true, file: uploadFile, displayName }
}
