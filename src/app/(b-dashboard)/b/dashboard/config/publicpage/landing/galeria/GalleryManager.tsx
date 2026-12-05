'use client'

import { useCallback, useMemo, useRef, useState } from 'react'
import Image from 'next/image'
import { Loader2, Trash2, Upload, ArrowUp, ArrowDown, Link2, AlertTriangle, X } from 'lucide-react'
import {
  uploadOptimizedLandingRaster,
  uploadOptimizedLandingRasterFromUrl,
} from '@/lib/landingRasterUpload'
import {
  addLandingGalleryImage,
  deleteLandingGalleryImage,
  reorderLandingGallery,
  updateLandingGalleryImage,
} from '@/lib/actions/landingGallery'
import { LANDING_GALLERY_MAX_ITEMS, type LandingGalleryItem } from '@/lib/landing-types'
import { discardOrphanBusinessAsset } from '@/lib/storage/pending-business-asset-client'
import { AdminMediaMetaBlock } from '@/components/dashboard/AdminMediaMetaBlock'
import { ProfileAutoSaveStatus } from '@/app/(b-dashboard)/b/dashboard/profile/ProfileAutoSaveStatus'
import { useDebouncedAutoSave } from '@/app/(b-dashboard)/b/dashboard/profile/useDebouncedAutoSave'
import { useDeferredRouteRefresh } from '@/app/(b-dashboard)/b/dashboard/profile/useDeferredRouteRefresh'

interface Props {
  userId: string
  initialItems: LandingGalleryItem[]
  showAdminMediaMeta?: boolean
}

type GalleryMetaRow = { id: string; label: string }

type GallerySavePayload = {
  order: string[]
  meta: GalleryMetaRow[]
}

export function GalleryManager({ userId, initialItems, showAdminMediaMeta = false }: Props) {
  const refreshRoute = useDeferredRouteRefresh()
  const [items, setItems] = useState<LandingGalleryItem[]>(initialItems)
  const [uploading, setUploading] = useState(false)
  const [pendingFile, setPendingFile] = useState<File | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [imageUrlDraft, setImageUrlDraft] = useState('')
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null)
  const savedMetaRef = useRef<GalleryMetaRow[]>(
    initialItems.map((it) => ({
      id: it.id,
      label: it.label ?? it.alt_text ?? '',
    })),
  )
  const fileInputRef = useRef<HTMLInputElement>(null)

  const savePayload: GallerySavePayload = useMemo(
    () => ({
      order: items.map((it) => it.id),
      meta: items.map((it) => ({
        id: it.id,
        label: it.label ?? it.alt_text ?? '',
      })),
    }),
    [items],
  )

  const performSave = useCallback(async (payload: GallerySavePayload) => {
    const orderRes = await reorderLandingGallery(payload.order)
    if (orderRes.error) return orderRes

    for (const row of payload.meta) {
      const baseline = savedMetaRef.current.find((m) => m.id === row.id)
      if (!baseline) continue
      if (baseline.label === row.label) continue

      const res = await updateLandingGalleryImage({ id: row.id, label: row.label })
      if (res.error) return res
      savedMetaRef.current = savedMetaRef.current.map((m) =>
        m.id === row.id ? { ...m, label: row.label } : m,
      )
    }

    return { success: true as const }
  }, [])

  const { status, errorMessage } = useDebouncedAutoSave({
    values: savePayload,
    enabled: items.length > 0,
    save: performSave,
    onSuccess: refreshRoute,
  })

  const displayError = error ?? errorMessage
  const atGalleryLimit = items.length >= LANDING_GALLERY_MAX_ITEMS

  function assertCanAddImage() {
    if (items.length >= LANDING_GALLERY_MAX_ITEMS) {
      throw new Error(`Máximo de ${LANDING_GALLERY_MAX_ITEMS} imagens na galeria.`)
    }
  }

  async function handleUpload(file: File) {
    setError(null)
    setPendingFile(file)
    setUploading(true)
    let uploadedUrl: string | undefined
    try {
      assertCanAddImage()
      uploadedUrl = await uploadOptimizedLandingRaster(userId, 'gallery', file)
      const added = await addLandingGalleryImage({ imageUrl: uploadedUrl })
      if (added.error || !added.item) throw new Error(added.error ?? 'Falha ao registrar imagem.')

      const item = added.item
      setItems((prev) => [...prev, item])
      savedMetaRef.current = [
        ...savedMetaRef.current,
        { id: item.id, label: item.label ?? item.alt_text ?? '' },
      ]
      refreshRoute()
    } catch (e) {
      if (uploadedUrl) discardOrphanBusinessAsset(uploadedUrl)
      setError(e instanceof Error ? e.message : 'Falha no upload.')
    } finally {
      setUploading(false)
      setPendingFile(null)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (file) void handleUpload(file)
  }

  async function handleAddFromUrl() {
    const trimmed = imageUrlDraft.trim()
    if (!trimmed) return
    setError(null)
    setUploading(true)
    let uploadedUrl: string | undefined
    try {
      assertCanAddImage()
      uploadedUrl = await uploadOptimizedLandingRasterFromUrl(userId, 'gallery', trimmed)
      const added = await addLandingGalleryImage({ imageUrl: uploadedUrl })
      if (added.error || !added.item) throw new Error(added.error ?? 'Falha ao registrar imagem.')
      const item = added.item
      setItems((prev) => [...prev, item])
      savedMetaRef.current = [
        ...savedMetaRef.current,
        { id: item.id, label: item.label ?? item.alt_text ?? '' },
      ]
      setImageUrlDraft('')
      refreshRoute()
    } catch (e) {
      if (uploadedUrl) discardOrphanBusinessAsset(uploadedUrl)
      setError(e instanceof Error ? e.message : 'Falha ao adicionar por URL.')
    } finally {
      setUploading(false)
    }
  }

  function handleMove(id: string, delta: number) {
    setItems((prev) => {
      const idx = prev.findIndex((it) => it.id === id)
      if (idx === -1) return prev
      const target = idx + delta
      if (target < 0 || target >= prev.length) return prev
      const next = [...prev]
      const [moved] = next.splice(idx, 1)
      next.splice(target, 0, moved)
      return next
    })
  }

  function updateItemLabel(id: string, label: string) {
    setItems((prev) =>
      prev.map((it) => (it.id === id ? { ...it, label, alt_text: label || null } : it)),
    )
  }

  function confirmDeleteImage() {
    const id = deleteConfirmId
    if (!id) return
    setDeleteConfirmId(null)
    void (async () => {
      const res = await deleteLandingGalleryImage(id)
      if (res.error) setError(res.error)
      else {
        setItems((prev) => prev.filter((it) => it.id !== id))
        savedMetaRef.current = savedMetaRef.current.filter((m) => m.id !== id)
        refreshRoute()
      }
    })()
  }

  const pendingDeleteItem = deleteConfirmId ? items.find((it) => it.id === deleteConfirmId) : null

  return (
    <div className="space-y-5 p-4 sm:p-6">
      <ProfileAutoSaveStatus
        status={displayError ? 'error' : status}
        errorMessage={displayError}
      />

      <div className="flex flex-col gap-3">
        <p className="text-xs text-on-surface-variant">
          {items.length}/{LANDING_GALLERY_MAX_ITEMS} imagens
          {atGalleryLimit ? ' · limite atingido' : ''}
        </p>

        {!atGalleryLimit && (
          <>
            <AdminMediaMetaBlock
              show={showAdminMediaMeta}
              kind="image"
              file={pendingFile}
              label="Arquivo selecionado"
            />
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={handleFileChange}
                className="hidden"
                disabled={uploading}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                className="gradient-primary inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-bold text-on-primary shadow-sm transition-all hover:brightness-110 active:scale-[0.99] cursor-pointer disabled:opacity-50 sm:h-auto sm:w-auto"
              >
                {uploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                {uploading ? 'Enviando…' : 'Adicionar imagem'}
              </button>
            </div>
            <div className="flex flex-col sm:flex-row gap-2 sm:items-center max-w-2xl">
              <input
                type="url"
                value={imageUrlDraft}
                onChange={(e) => setImageUrlDraft(e.target.value)}
                placeholder="https://… (PNG/JPG/WebP — convertemos para WebP)"
                disabled={uploading}
                className="flex-1 min-w-0 rounded-xl border border-outline-variant/40 px-3 py-2 text-xs bg-surface-container-lowest"
              />
              <button
                type="button"
                onClick={() => void handleAddFromUrl()}
                disabled={uploading || !imageUrlDraft.trim()}
                className="inline-flex h-11 w-full shrink-0 items-center justify-center gap-2 rounded-xl border border-outline-variant/50 px-4 py-2 text-sm font-bold text-on-surface transition-colors hover:bg-surface-container-high/60 active:scale-[0.99] cursor-pointer disabled:opacity-50 sm:h-auto sm:w-auto"
              >
                <Link2 className="w-4 h-4" />
                Adicionar por URL
              </button>
            </div>
          </>
        )}
      </div>

      {items.length === 0 ? (
        <p className="text-sm text-on-surface-variant">
          Nenhuma imagem ainda. Envie um arquivo ou cole um link https de imagem.
        </p>
      ) : (
        <ul className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {items.map((item, idx) => (
            <li
              key={item.id}
              className="flex gap-3 p-3 rounded-2xl border border-outline-variant/40 bg-surface-container-low/30"
            >
              <div className="relative w-28 h-28 rounded-xl overflow-hidden shrink-0 bg-surface-container">
                <Image
                  src={item.image_url}
                  alt={item.label || item.alt_text || 'Imagem'}
                  fill
                  className="object-cover"
                  unoptimized
                />
              </div>
              <div className="flex-1 min-w-0 flex flex-col gap-2">
                <AdminMediaMetaBlock
                  show={showAdminMediaMeta}
                  kind="image"
                  url={item.image_url}
                  label={`Galeria ${idx + 1}`}
                />
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-semibold text-on-surface-variant">
                    Legenda (opcional)
                  </span>
                  <input
                    type="text"
                    value={item.label ?? item.alt_text ?? ''}
                    onChange={(e) => updateItemLabel(item.id, e.target.value)}
                    placeholder="Ex.: Atendimento"
                    className="rounded-lg border border-outline-variant/40 px-2.5 py-1.5 text-xs bg-surface-container-lowest"
                  />
                </label>
                <div className="flex items-center gap-1 mt-auto">
                  <button
                    type="button"
                    onClick={() => handleMove(item.id, -1)}
                    disabled={idx === 0}
                    className="p-1.5 rounded-lg hover:bg-primary/10 hover:text-primary text-on-surface-variant disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                    aria-label="Mover para cima"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleMove(item.id, 1)}
                    disabled={idx === items.length - 1}
                    className="p-1.5 rounded-lg hover:bg-primary/10 hover:text-primary text-on-surface-variant disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                    aria-label="Mover para baixo"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteConfirmId(item.id)}
                    className="ml-auto cursor-pointer rounded-lg p-1.5 text-on-surface-variant hover:bg-error/10 hover:text-error"
                    aria-label="Remover imagem"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}

      {deleteConfirmId && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="gallery-delete-title"
        >
          <button
            type="button"
            className="absolute inset-0 cursor-pointer bg-black/50"
            aria-label="Fechar"
            onClick={() => setDeleteConfirmId(null)}
          />
          <div className="relative z-10 w-full max-w-md rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-5 shadow-xl dark:bg-surface-container-lowest">
            <button
              type="button"
              onClick={() => setDeleteConfirmId(null)}
              className="absolute right-3 top-3 rounded-lg p-1.5 text-on-surface-variant hover:bg-surface-container-high cursor-pointer"
              aria-label="Fechar"
            >
              <X className="h-4 w-4" />
            </button>
            <div className="flex gap-3 pr-8">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-error/15 text-error">
                <AlertTriangle className="h-5 w-5" aria-hidden />
              </span>
              <div className="min-w-0">
                <h3 id="gallery-delete-title" className="text-base font-bold text-on-surface">
                  Remover imagem da galeria?
                </h3>
                <p className="mt-1 text-sm text-on-surface-variant leading-relaxed">
                  {pendingDeleteItem
                    ? `A imagem “${pendingDeleteItem.label?.trim() || 'sem legenda'}” será removida da landing. Não dá para desfazer.`
                    : 'Esta imagem será removida da landing. Não dá para desfazer.'}
                </p>
              </div>
            </div>
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setDeleteConfirmId(null)}
                className="inline-flex h-11 w-full items-center justify-center rounded-xl border border-outline-variant/50 px-4 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-container-high cursor-pointer sm:h-10 sm:w-auto"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmDeleteImage}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-error px-4 text-sm font-semibold text-on-error transition-opacity hover:opacity-90 active:scale-[0.99] cursor-pointer sm:h-10 sm:w-auto"
              >
                <Trash2 className="h-4 w-4" aria-hidden />
                Remover
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
