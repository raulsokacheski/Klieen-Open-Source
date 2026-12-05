'use client'

import { useCallback, useEffect, useRef } from 'react'
import { discardBusinessAssetUrl } from '@/lib/actions/storage'

function normalizeMediaUrl(value: string | null | undefined): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null
}

/** Fire-and-forget: remove objeto órfão em business-assets (upload não salvo no banco). */
export function discardOrphanBusinessAsset(url: string | null | undefined): void {
  const trimmed = normalizeMediaUrl(url)
  if (!trimmed) return
  void discardBusinessAssetUrl(trimmed)
}

/**
 * Descarta URL recém-enviada quando o save no banco falhou ou foi cancelado.
 * Compara com o valor já persistido (`savedUrl`).
 */
export function discardUncommittedBusinessAsset(
  savedUrl: string | null | undefined,
  uploadedUrl: string | null | undefined,
): void {
  const saved = normalizeMediaUrl(savedUrl)
  const uploaded = normalizeMediaUrl(uploadedUrl)
  if (uploaded && uploaded !== saved) discardOrphanBusinessAsset(uploaded)
}

export function discardUncommittedBusinessAssets(
  pairs: Array<{ saved: string | null | undefined; uploaded: string | null | undefined }>,
): void {
  for (const pair of pairs) {
    discardUncommittedBusinessAsset(pair.saved, pair.uploaded)
  }
}

/**
 * Rastreia uploads em business-assets ainda não persistidos.
 * `savedUrl` = valor já gravado ao abrir o formulário.
 */
export function usePendingBusinessAssetUpload(savedUrl: string | null) {
  const committedRef = useRef<string | null>(normalizeMediaUrl(savedUrl))

  useEffect(() => {
    committedRef.current = normalizeMediaUrl(savedUrl)
  }, [savedUrl])

  const isOrphan = useCallback((url: string | null | undefined) => {
    const draft = normalizeMediaUrl(url)
    if (!draft) return false
    return draft !== committedRef.current
  }, [])

  const discardIfOrphan = useCallback((url: string | null | undefined) => {
    if (isOrphan(url)) discardOrphanBusinessAsset(url)
  }, [isOrphan])

  const markCommitted = useCallback((url?: string | null) => {
    committedRef.current = normalizeMediaUrl(url ?? null)
  }, [])

  const discardPending = useCallback((draftUrl: string | null | undefined) => {
    discardIfOrphan(draftUrl)
  }, [discardIfOrphan])

  return { discardIfOrphan, markCommitted, discardPending, isOrphan }
}
