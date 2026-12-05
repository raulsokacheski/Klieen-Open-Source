/** Constantes e helpers compartilhados (seguros no client e no server). */

export const APP_RELEASES_BUCKET = 'app-releases' as const

/** Limite alinhado ao bucket (50 MB). */
export const APP_RELEASE_MAX_BYTES = 50 * 1024 * 1024

/** URL assinada de download: 5 minutos. */
export const APP_RELEASE_DOWNLOAD_SIGNED_TTL_SEC = 5 * 60

/** Path fixo no bucket — cada upload sobrescreve o anterior. */
export const APP_RELEASE_STORAGE_PATH = 'current/klieen-android.apk'

export type MobileAppReleaseCurrent = {
  version: string
  notes: string | null
  storage_path: string
  file_name: string
  file_size_bytes: number
  uploaded_by: string | null
  updated_at: string
}

export function formatAppReleaseFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function isValidApkFileName(fileName: string): boolean {
  const base = fileName.trim().split(/[/\\]/).pop() ?? ''
  return /^[\w.\- ()]+\.apk$/i.test(base) && !base.toLowerCase().endsWith('.apk.exe')
}

/** Versão curta para exibição (ex.: 1.0.3 ou 1.0.3-internal). */
export function normalizeAppReleaseVersion(raw: string): string | null {
  const version = raw.trim().slice(0, 40)
  if (!/^[0-9A-Za-z][0-9A-Za-z._+\-]{0,39}$/.test(version)) return null
  return version
}
