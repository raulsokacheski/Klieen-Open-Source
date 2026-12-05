import 'server-only'

import { createAdminClient } from '@/lib/db-client/admin'

export const BUSINESS_ASSETS_BUCKET = 'business-assets'

/** Extrai o path do objeto a partir da public URL do Supabase; null para URLs externas. */
export function storagePathFromPublicUrl(bucket: string, url: string): string | null {
  const marker = `/object/public/${bucket}/`
  const i = url.indexOf(marker)
  return i === -1 ? null : decodeURIComponent(url.slice(i + marker.length).split('?')[0])
}

function normalizeMediaUrl(value: string | null | undefined): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

/** Paths de URLs substituídas ou removidas (null no campo novo). */
export function collectDroppedStoragePaths(
  bucket: string,
  fields: Array<{ previous: string | null | undefined; next: string | null | undefined }>,
): string[] {
  const paths: string[] = []
  for (const { previous, next } of fields) {
    const prev = normalizeMediaUrl(previous)
    const nxt = normalizeMediaUrl(next)
    if (prev && prev !== nxt) {
      const p = storagePathFromPublicUrl(bucket, prev)
      if (p) paths.push(p)
    }
  }
  return paths
}

/** Paths de URLs a apagar (exclusão de entidade). */
export function collectStoragePathsForUrls(
  bucket: string,
  urls: Array<string | null | undefined>,
): string[] {
  const paths: string[] = []
  for (const url of urls) {
    const normalized = normalizeMediaUrl(url)
    if (!normalized) continue
    const p = storagePathFromPublicUrl(bucket, normalized)
    if (p) paths.push(p)
  }
  return paths
}

export function removeStoragePathsBestEffort(bucket: string, paths: string[]): void {
  const unique = [...new Set(paths)]
  if (unique.length === 0) return
  void createAdminClient().storage.from(bucket).remove(unique)
}

export function removeReplacedMediaBestEffort(
  bucket: string,
  fields: Array<{ previous: string | null | undefined; next: string | null | undefined }>,
): void {
  removeStoragePathsBestEffort(bucket, collectDroppedStoragePaths(bucket, fields))
}

export function removeMediaUrlsBestEffort(
  bucket: string,
  urls: Array<string | null | undefined>,
): void {
  removeStoragePathsBestEffort(bucket, collectStoragePathsForUrls(bucket, urls))
}
