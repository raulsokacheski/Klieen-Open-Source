/** Limites de upload do módulo Arquivos do prontuário (cliente + servidor). */

export const PRONTUARIO_MAX_FILE_BYTES = 5 * 1024 * 1024

/** Path seguro no bucket patient-records: prontuarios/{businessId}/... sem traversal. */
export function isSafeProntuarioStoragePath(filePath: string, businessId: string): boolean {
  const trimmed = filePath.trim()
  if (!businessId || !trimmed) return false
  if (trimmed.includes('..') || trimmed.includes('\\') || trimmed.includes('\0')) return false
  const expectedPrefix = `prontuarios/${businessId}/`
  return trimmed.startsWith(expectedPrefix) && trimmed.length > expectedPrefix.length
}

export const PRONTUARIO_FILE_ACCEPT =
  'application/pdf,image/jpeg,image/png,image/webp,.pdf,.png,.jpg,.jpeg,.webp'

export const PRONTUARIO_FILE_FORMATS_LABEL = 'PDF, PNG, JPG ou WebP'

const ALLOWED_MIME = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
])

const ALLOWED_EXT = new Set(['pdf', 'png', 'jpg', 'jpeg', 'webp'])

export function validateProntuarioFileFormat(fileName: string, mimeType: string): string | null {
  const ext = fileName.includes('.') ? (fileName.split('.').pop()?.toLowerCase() ?? '') : ''
  const mime = mimeType.toLowerCase().split(';')[0].trim()
  const mimeOk = mime.length > 0 && ALLOWED_MIME.has(mime)
  const extOk = ext.length > 0 && ALLOWED_EXT.has(ext)

  if (!mimeOk && !extOk) {
    return `Formato não permitido. Use ${PRONTUARIO_FILE_FORMATS_LABEL}.`
  }

  return null
}

export function validateProntuarioFileSize(fileSize: number): string | null {
  if (!Number.isFinite(fileSize) || fileSize <= 0) {
    return 'Arquivo inválido.'
  }
  if (fileSize > PRONTUARIO_MAX_FILE_BYTES) {
    return 'Arquivo excede o limite de 5 MB.'
  }
  return null
}

export function validateProntuarioFileUpload(
  fileName: string,
  fileSize: number,
  mimeType: string,
): string | null {
  return (
    validateProntuarioFileFormat(fileName, mimeType) ??
    validateProntuarioFileSize(fileSize)
  )
}
