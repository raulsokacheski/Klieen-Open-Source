'use client'

import { useRef, useState } from 'react'
import Image from 'next/image'
import { Loader2, Trash2, Upload, ImageIcon, AlertTriangle, X } from 'lucide-react'
import { AdminMediaMetaBlock } from '@/components/dashboard/AdminMediaMetaBlock'
import { useDeferredRouteRefresh } from '@/app/(b-dashboard)/b/dashboard/profile/useDeferredRouteRefresh'
import { updateLandingTexts } from '@/lib/actions/landingPage'
import {
  uploadOptimizedLandingRaster,
  uploadOptimizedLandingRasterFromUrl,
} from '@/lib/landingRasterUpload'
import { discardOrphanBusinessAsset } from '@/lib/storage/pending-business-asset-client'

interface Props {
  userId: string
  initialUrl: string | null
  showAdminMediaMeta?: boolean
}

export function AboutSectionImageUpload({ userId, initialUrl, showAdminMediaMeta = false }: Props) {
  const refreshRoute = useDeferredRouteRefresh()
  const [url, setUrl] = useState(initialUrl ?? '')
  const [pendingFile, setPendingFile] = useState<File | null>(null)
  const [linkDraft, setLinkDraft] = useState('')
  const [linkBusy, setLinkBusy] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [removeConfirmOpen, setRemoveConfirmOpen] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  async function handleFile(file: File) {
    setError(null)
    setPendingFile(file)
    setUploading(true)
    let uploadedUrl: string | undefined
    try {
      uploadedUrl = await uploadOptimizedLandingRaster(userId, 'about', file)
      const saved = await updateLandingTexts({ about_image_url: uploadedUrl })
      if (saved.error) throw new Error(saved.error)
      setUrl(uploadedUrl)
      refreshRoute()
    } catch (e) {
      if (uploadedUrl) discardOrphanBusinessAsset(uploadedUrl)
      setError(e instanceof Error ? e.message : 'Erro no upload.')
    } finally {
      setUploading(false)
      setPendingFile(null)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  async function handleApplyImageUrl() {
    const trimmed = linkDraft.trim()
    if (!trimmed) return
    setError(null)
    setLinkBusy(true)
    let uploadedUrl: string | undefined
    try {
      uploadedUrl = await uploadOptimizedLandingRasterFromUrl(userId, 'about', trimmed)
      const saved = await updateLandingTexts({ about_image_url: uploadedUrl })
      if (saved.error) throw new Error(saved.error)
      setUrl(uploadedUrl)
      setLinkDraft('')
      refreshRoute()
    } catch (e) {
      if (uploadedUrl) discardOrphanBusinessAsset(uploadedUrl)
      setError(e instanceof Error ? e.message : 'Erro ao salvar URL.')
    } finally {
      setLinkBusy(false)
    }
  }

  async function confirmRemoveAboutImage() {
    setRemoveConfirmOpen(false)
    setError(null)
    const saved = await updateLandingTexts({ about_image_url: null })
    if (saved.error) setError(saved.error)
    else {
      setUrl('')
      refreshRoute()
    }
  }

  return (
    <div className="rounded-2xl border border-outline-variant/40 bg-surface-container-low/40 p-4 space-y-3">
      <p className="text-xs font-bold uppercase tracking-widest text-outline">Imagem</p>

      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative w-full max-w-[200px] aspect-[4/5] rounded-xl overflow-hidden bg-surface-container border border-outline-variant/30 shrink-0">
          {url ? (
            <Image src={url} alt="Prévia seção Sobre" fill className="object-cover" unoptimized />
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-on-surface-variant px-2 text-center">
              <ImageIcon className="w-8 h-8 opacity-50" />
              <span className="text-[10px]">Sem imagem — usa banner do perfil</span>
            </div>
          )}
        </div>

        <div className="flex-1 min-w-0 space-y-2">
          <AdminMediaMetaBlock
            show={showAdminMediaMeta}
            kind="image"
            url={url || undefined}
            file={pendingFile}
            label="Imagem seção Sobre"
          />
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="url"
              value={linkDraft}
              onChange={(e) => setLinkDraft(e.target.value)}
              placeholder="https://…"
              disabled={uploading || linkBusy}
              className="flex-1 min-w-0 rounded-lg border border-outline-variant/40 px-2.5 py-1.5 text-xs bg-surface-container-lowest"
            />
            <button
              type="button"
              onClick={() => void handleApplyImageUrl()}
              disabled={uploading || linkBusy || !linkDraft.trim()}
              className="inline-flex items-center justify-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-lg border border-outline-variant/50 text-on-surface hover:bg-surface-container-high/60 cursor-pointer disabled:opacity-50 shrink-0"
            >
              {linkBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'URL'}
            </button>
          </div>

          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className="hidden"
            disabled={uploading}
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) void handleFile(file)
            }}
          />

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              className="inline-flex items-center gap-2 rounded-xl gradient-primary text-on-primary font-semibold text-xs px-4 py-2 hover:brightness-110 disabled:opacity-50 cursor-pointer"
            >
              {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              {uploading ? 'Enviando…' : 'Enviar arquivo'}
            </button>
            {url && (
              <button
                type="button"
                onClick={() => setRemoveConfirmOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-on-surface-variant transition-colors hover:bg-error/5 hover:text-error cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Remover
              </button>
            )}
          </div>

          {error && (
            <p className="text-xs text-error" role="alert">
              {error}
            </p>
          )}
        </div>
      </div>

      {removeConfirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="about-image-remove-title"
        >
          <button
            type="button"
            className="absolute inset-0 cursor-pointer bg-black/50"
            aria-label="Fechar"
            onClick={() => setRemoveConfirmOpen(false)}
          />
          <div className="relative z-10 w-full max-w-md rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-5 shadow-xl">
            <button
              type="button"
              onClick={() => setRemoveConfirmOpen(false)}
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
                <h3 id="about-image-remove-title" className="text-base font-bold text-on-surface">
                  Remover imagem?
                </h3>
                <p className="mt-1 text-sm text-on-surface-variant">
                  A seção Sobre usará o banner do perfil.
                </p>
              </div>
            </div>
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setRemoveConfirmOpen(false)}
                className="inline-flex h-11 w-full items-center justify-center rounded-xl border border-outline-variant/50 px-4 text-sm font-semibold text-on-surface hover:bg-surface-container-high cursor-pointer sm:h-10 sm:w-auto"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void confirmRemoveAboutImage()}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-error px-4 text-sm font-semibold text-on-error hover:opacity-90 cursor-pointer sm:h-10 sm:w-auto"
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
