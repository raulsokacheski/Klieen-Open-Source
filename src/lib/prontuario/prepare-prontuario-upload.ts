'use client'

import { compressProntuarioImageToWebp } from '@/lib/compressImage'
import {
  validateProntuarioFileFormat,
  validateProntuarioFileSize,
} from '@/lib/prontuario/file-upload'

function isPdf(file: File): boolean {
  const mime = file.type.toLowerCase()
  if (mime === 'application/pdf') return true
  const ext = file.name.split('.').pop()?.toLowerCase()
  return ext === 'pdf'
}

export type PrepareProntuarioUploadResult =
  | { ok: true; file: File; displayName: string; optimized: boolean }
  | { ok: false; error: string }

/**
 * Valida o arquivo, compacta imagens ao máximo (WebP) e garante limite de 5 MB no resultado.
 * PDFs seguem sem alteração.
 */
export async function prepareProntuarioUploadFile(
  file: File,
): Promise<PrepareProntuarioUploadResult> {
  const formatError = validateProntuarioFileFormat(file.name, file.type)
  if (formatError) return { ok: false, error: formatError }

  if (isPdf(file)) {
    const sizeError = validateProntuarioFileSize(file.size)
    if (sizeError) return { ok: false, error: sizeError }
    return { ok: true, file, displayName: file.name, optimized: false }
  }

  const inputSizeError = validateProntuarioFileSize(file.size)
  if (inputSizeError) {
    return { ok: false, error: inputSizeError }
  }

  let uploadFile: File
  try {
    uploadFile = await compressProntuarioImageToWebp(file)
  } catch {
    return { ok: false, error: 'Não foi possível otimizar a imagem.' }
  }

  if (uploadFile.type !== 'image/webp') {
    return { ok: false, error: 'Não foi possível otimizar a imagem.' }
  }

  const outputSizeError = validateProntuarioFileSize(uploadFile.size)
  if (outputSizeError) {
    return {
      ok: false,
      error:
        'Imagem muito grande mesmo após otimização. Reduza a resolução ou envie em PDF.',
    }
  }

  const displayName = file.name

  return {
    ok: true,
    file: uploadFile,
    displayName,
    optimized: true,
  }
}
