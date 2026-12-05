'use client'

import { useCallback, useEffect, useRef, useState, useTransition } from 'react'
import { Loader2, Trash2, Upload, Film, Link2, AlertTriangle, X } from 'lucide-react'
import { AdminMediaMetaBlock } from '@/components/dashboard/AdminMediaMetaBlock'
import { ProfileAutoSaveStatus } from '@/app/(b-dashboard)/b/dashboard/profile/ProfileAutoSaveStatus'
import { useDeferredRouteRefresh } from '@/app/(b-dashboard)/b/dashboard/profile/useDeferredRouteRefresh'
import type { ProfileAutoSaveStatus as SaveStatus } from '@/app/(b-dashboard)/b/dashboard/profile/profileFormAutoSave'
import { LpVideoMedia } from '@/components/lp/LpVideoMedia'
import { uploadOptimizedLandingVideo } from '@/lib/landingVideoUpload'
import { getSignedUploadUrl } from '@/lib/actions/storage'
import { removeLandingVideo, setLandingVideo, setLandingVideoFrame } from '@/lib/actions/landingVideos'
import {
  LANDING_VIDEO_SLOTS,
  type LandingVideoItem,
  type LandingVideoSlot,
} from '@/lib/landing-types'
import {
  normalizeLandingVideoFramePreset,
  type LandingVideoFramePreset,
} from '@/lib/videoFramePreset'
import { isYoutubeUrl } from '@/lib/youtube-embed'
import { VideoFramePresetPicker } from './VideoFramePresetPicker'
import { detectVideoPresetFromFile, detectVideoPresetFromVideoUrl } from './detectVideoPresetClient'
import { captureVideoPosterFromFile } from './captureVideoPosterClient'
import { discardOrphanBusinessAsset } from '@/lib/storage/pending-business-asset-client'

interface Props {
  userId: string
  initialVideos: LandingVideoItem[]
  showAdminMediaMeta?: boolean
}

interface SlotConfig {
  id: LandingVideoSlot
  group: 'carousel' | 'single'
  label: string
  description: string
}

const SLOTS: SlotConfig[] = [
  {
    id: 'carousel_1',
    group: 'carousel',
    label: 'Carrossel — Vídeo 1',
    description: 'Primeiro vídeo no carrossel.',
  },
  {
    id: 'carousel_2',
    group: 'carousel',
    label: 'Carrossel — Vídeo 2',
    description: 'Segundo vídeo no carrossel.',
  },
  {
    id: 'carousel_3',
    group: 'carousel',
    label: 'Carrossel — Vídeo 3',
    description: 'Terceiro vídeo no carrossel.',
  },
  {
    id: 'single_1',
    group: 'single',
    label: 'Destaque 1 (vídeo único)',
    description: 'Bloco com vídeo + texto à direita.',
  },
  {
    id: 'single_2',
    group: 'single',
    label: 'Destaque 2 (vídeo único)',
    description: 'Bloco com vídeo + texto à esquerda.',
  },
]

export function VideosManager({ userId, initialVideos, showAdminMediaMeta = false }: Props) {
  const refreshRoute = useDeferredRouteRefresh()
  const [videos, setVideos] = useState<Record<string, string | null>>(() => {
    const map: Record<string, string | null> = {}
    for (const slot of LANDING_VIDEO_SLOTS) map[slot] = null
    for (const v of initialVideos) map[v.slot] = v.video_url
    return map
  })
  const [frames, setFrames] = useState<Record<LandingVideoSlot, LandingVideoFramePreset>>(() => {
    const map = {} as Record<LandingVideoSlot, LandingVideoFramePreset>
    for (const slot of LANDING_VIDEO_SLOTS) map[slot] = '16:9'
    for (const v of initialVideos) {
      map[v.slot] = normalizeLandingVideoFramePreset(v.frame_preset)
    }
    return map
  })
  const [posters, setPosters] = useState<Record<LandingVideoSlot, string | null>>(() => {
    const map = {} as Record<LandingVideoSlot, string | null>
    for (const slot of LANDING_VIDEO_SLOTS) map[slot] = null
    for (const v of initialVideos) {
      map[v.slot] = v.poster_url?.trim() || null
    }
    return map
  })
  const [busySlot, setBusySlot] = useState<LandingVideoSlot | null>(null)
  const [optimizingSlot, setOptimizingSlot] = useState<LandingVideoSlot | null>(null)
  const [optimizeProgress, setOptimizeProgress] = useState(0)
  const [pendingFiles, setPendingFiles] = useState<Partial<Record<LandingVideoSlot, File>>>({})
  const [error, setError] = useState<string | null>(null)
  const [deleteConfirmSlot, setDeleteConfirmSlot] = useState<LandingVideoSlot | null>(null)
  const [autoStatus, setAutoStatus] = useState<SaveStatus>('idle')
  const savedHideTimerRef = useRef<number | null>(null)
  const [, startTransition] = useTransition()

  const markSaved = useCallback(() => {
    setAutoStatus('saved')
    if (savedHideTimerRef.current) window.clearTimeout(savedHideTimerRef.current)
    savedHideTimerRef.current = window.setTimeout(() => {
      savedHideTimerRef.current = null
      setAutoStatus('idle')
    }, 2200)
  }, [])

  const markSaving = useCallback(() => {
    setAutoStatus('saving')
    setError(null)
  }, [])

  const markError = useCallback((message: string) => {
    setAutoStatus('error')
    setError(message)
  }, [])

  async function handleUpload(slot: LandingVideoSlot, file: File) {
    let uploadedVideoUrl: string | undefined
    let uploadedPosterUrl: string | undefined
    markSaving()
    setBusySlot(slot)
    setPendingFiles((prev) => ({ ...prev, [slot]: file }))
    try {
      let presetForUpload = frames[slot]
      try {
        presetForUpload = await detectVideoPresetFromFile(file)
        setFrames((prev) => ({ ...prev, [slot]: presetForUpload }))
      } catch {
        /* mantém preset já escolhido na UI */
      }

      setOptimizingSlot(slot)
      setOptimizeProgress(0)
      try {
        uploadedVideoUrl = await uploadOptimizedLandingVideo(userId, slot, file, (ratio) => {
          setOptimizeProgress(ratio)
        })
      } finally {
        setOptimizingSlot(null)
      }

      try {
        const posterBlob = await captureVideoPosterFromFile(file)
        if (posterBlob && posterBlob.size > 0) {
          const posterPath = `${userId}/landing/videos/${slot}-poster-${Date.now()}.jpg`
          const posterUpload = await getSignedUploadUrl('business-assets', posterPath, { upsert: true })
          if (!('error' in posterUpload)) {
            const put = await fetch(posterUpload.signedUrl, {
              method: 'PUT',
              body: posterBlob,
              headers: { 'Content-Type': posterBlob.type || 'image/jpeg' },
            })
            if (put.ok) uploadedPosterUrl = posterUpload.publicUrl
          }
        }
      } catch {
        /* capa opcional */
      }

      const saved = await setLandingVideo({
        slot,
        videoUrl: uploadedVideoUrl!,
        framePreset: presetForUpload,
        posterUrl: uploadedPosterUrl ?? null,
      })
      if (saved.error || !saved.item) {
        throw new Error(saved.error ?? 'Falha ao registrar vídeo.')
      }

      setVideos((prev) => ({ ...prev, [slot]: saved.item!.video_url }))
      setPosters((prev) => ({
        ...prev,
        [slot]: saved.item!.poster_url?.trim() || null,
      }))
      setFrames((prev) => ({
        ...prev,
        [slot]: normalizeLandingVideoFramePreset(saved.item!.frame_preset),
      }))
      markSaved()
      refreshRoute()
    } catch (e) {
      if (uploadedVideoUrl) discardOrphanBusinessAsset(uploadedVideoUrl)
      if (uploadedPosterUrl) discardOrphanBusinessAsset(uploadedPosterUrl)
      markError(e instanceof Error ? e.message : 'Falha no upload.')
    } finally {
      setBusySlot(null)
      setOptimizingSlot(null)
      setOptimizeProgress(0)
      setPendingFiles((prev) => {
        const next = { ...prev }
        delete next[slot]
        return next
      })
    }
  }

  function confirmRemoveVideo() {
    const slot = deleteConfirmSlot
    if (!slot) return
    setDeleteConfirmSlot(null)
    startTransition(async () => {
      const res = await removeLandingVideo(slot)
      if (res.error) setError(res.error)
      else {
        setVideos((prev) => ({ ...prev, [slot]: null }))
        setPosters((prev) => ({ ...prev, [slot]: null }))
        setFrames((prev) => ({ ...prev, [slot]: '16:9' }))
        refreshRoute()
      }
    })
  }

  const pendingDeleteSlotMeta = deleteConfirmSlot
    ? SLOTS.find((s) => s.id === deleteConfirmSlot)
    : null

  async function handleFramePreset(slot: LandingVideoSlot, preset: LandingVideoFramePreset) {
    const next = normalizeLandingVideoFramePreset(preset)
    setFrames((prev) => ({ ...prev, [slot]: next }))
    if (!videos[slot]) return

    markSaving()
    const res = await setLandingVideoFrame({ slot, framePreset: next })
    if (res.error) markError(res.error)
    else {
      markSaved()
      refreshRoute()
    }
  }

  function handleUrlSaved(
    slot: LandingVideoSlot,
    url: string,
    frameFromServer?: LandingVideoFramePreset,
    posterFromServer?: string | null,
  ) {
    setVideos((prev) => ({ ...prev, [slot]: url }))
    setPosters((prev) => ({
      ...prev,
      [slot]: posterFromServer?.trim() || null,
    }))
    if (frameFromServer) {
      setFrames((prev) => ({
        ...prev,
        [slot]: normalizeLandingVideoFramePreset(frameFromServer),
      }))
    }
    markSaved()
    refreshRoute()
  }

  return (
    <div className="space-y-5 p-4 sm:p-6">
      <ProfileAutoSaveStatus status={autoStatus} errorMessage={error} />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {SLOTS.map((slot) => (
          <SlotCard
            key={slot.id}
            slot={slot}
            videoUrl={videos[slot.id]}
            framePreset={frames[slot.id]}
            uploading={busySlot === slot.id}
            optimizing={optimizingSlot === slot.id}
            optimizeProgress={optimizingSlot === slot.id ? optimizeProgress : 0}
            onUpload={(file) => handleUpload(slot.id, file)}
            onDelete={() => setDeleteConfirmSlot(slot.id)}
            posterUrl={posters[slot.id]}
            onUrlSaved={(url, preset, poster) =>
              handleUrlSaved(slot.id, url, preset, poster)
            }
            onFramePresetChange={(preset) => void handleFramePreset(slot.id, preset)}
            onUrlSaveStart={markSaving}
            onUrlSaveError={markError}
            showAdminMediaMeta={showAdminMediaMeta}
            pendingFile={pendingFiles[slot.id] ?? null}
          />
        ))}
      </div>

      {deleteConfirmSlot && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="video-delete-title"
        >
          <button
            type="button"
            className="absolute inset-0 cursor-pointer bg-black/50"
            aria-label="Fechar"
            onClick={() => setDeleteConfirmSlot(null)}
          />
          <div className="relative z-10 w-full max-w-md rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-5 shadow-xl dark:bg-surface-container-lowest">
            <button
              type="button"
              onClick={() => setDeleteConfirmSlot(null)}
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
                <h3 id="video-delete-title" className="text-base font-bold text-on-surface">
                  Remover este vídeo?
                </h3>
                <p className="mt-1 text-sm text-on-surface-variant leading-relaxed">
                  {pendingDeleteSlotMeta
                    ? `O vídeo “${pendingDeleteSlotMeta.label}” será removido da landing. Não dá para desfazer.`
                    : 'O vídeo será removido da landing. Não dá para desfazer.'}
                </p>
              </div>
            </div>
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setDeleteConfirmSlot(null)}
                className="inline-flex h-11 w-full items-center justify-center rounded-xl border border-outline-variant/50 px-4 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-container-high cursor-pointer sm:h-10 sm:w-auto"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={confirmRemoveVideo}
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

interface SlotCardProps {
  slot: SlotConfig
  videoUrl: string | null
  framePreset: LandingVideoFramePreset
  posterUrl: string | null
  uploading: boolean
  optimizing: boolean
  optimizeProgress: number
  onUpload: (file: File) => void
  onDelete: () => void
  onUrlSaved: (
    url: string,
    frameFromServer?: LandingVideoFramePreset,
    posterFromServer?: string | null,
  ) => void
  onFramePresetChange: (preset: LandingVideoFramePreset) => void
  onUrlSaveStart: () => void
  onUrlSaveError: (message: string) => void
  showAdminMediaMeta: boolean
  pendingFile: File | null
}

function SlotCard({
  slot,
  videoUrl,
  framePreset,
  posterUrl,
  uploading,
  optimizing,
  optimizeProgress,
  onUpload,
  onDelete,
  onUrlSaved,
  onFramePresetChange,
  onUrlSaveStart,
  onUrlSaveError,
  showAdminMediaMeta,
  pendingFile,
}: SlotCardProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [linkDraft, setLinkDraft] = useState('')
  const [linkBusy, setLinkBusy] = useState(false)
  const [linkErr, setLinkErr] = useState<string | null>(null)
  const urlSaveTimerRef = useRef<number | null>(null)

  async function handleSaveUrl() {
    const trimmed = linkDraft.trim()
    if (!trimmed || trimmed === videoUrl) return
    setLinkErr(null)
    onUrlSaveStart()
    setLinkBusy(true)
    try {
      let presetToSave = framePreset
      if (isYoutubeUrl(trimmed)) {
        presetToSave = '16:9'
      } else {
        try {
          presetToSave = await detectVideoPresetFromVideoUrl(trimmed)
        } catch {
          presetToSave = framePreset
        }
      }

      const savedRes = await setLandingVideo({
        slot: slot.id,
        videoUrl: trimmed,
        framePreset: presetToSave,
        posterUrl: null,
      })
      if (savedRes.error || !savedRes.item) {
        throw new Error(savedRes.error ?? 'Falha ao salvar URL.')
      }
      onUrlSaved(
        savedRes.item.video_url,
        normalizeLandingVideoFramePreset(savedRes.item.frame_preset),
        savedRes.item.poster_url?.trim() || null,
      )
      setLinkDraft('')
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Falha ao salvar.'
      setLinkErr(msg)
      onUrlSaveError(msg)
    } finally {
      setLinkBusy(false)
    }
  }

  useEffect(() => {
    const trimmed = linkDraft.trim()
    if (!trimmed || trimmed === videoUrl) return

    if (urlSaveTimerRef.current) window.clearTimeout(urlSaveTimerRef.current)
    urlSaveTimerRef.current = window.setTimeout(() => {
      urlSaveTimerRef.current = null
      void handleSaveUrl()
    }, 700)

    return () => {
      if (urlSaveTimerRef.current) {
        window.clearTimeout(urlSaveTimerRef.current)
        urlSaveTimerRef.current = null
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkDraft, videoUrl])

  return (
    <div className="rounded-2xl border border-outline-variant/40 bg-surface-container-low/30 p-4 space-y-3">
      <div className="flex items-start gap-3">
        <span className="flex items-center justify-center w-8 h-8 rounded-lg bg-primary/10 text-primary shrink-0">
          <Film className="w-4 h-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-on-surface">{slot.label}</p>
          <p className="text-xs text-on-surface-variant">{slot.description}</p>
        </div>
      </div>

      {/* Centraliza o quadro do vídeo; fundo do player herda o cinza do cartão (sem máscara preta). */}
      <div className="flex w-full justify-center rounded-xl border border-outline-variant/30 bg-surface-container-low/40 p-1 max-h-[min(52vh,420px)] overflow-hidden">
        {videoUrl ? (
          <LpVideoMedia
            key={`${videoUrl}-${framePreset}-${posterUrl ?? ''}`}
            url={videoUrl}
            framePreset={framePreset}
            title={slot.label}
            posterUrl={posterUrl}
            frameClassName="max-h-[min(52vh,420px)]"
          />
        ) : (
          <div className="aspect-video w-full min-h-[120px] max-h-[200px] flex items-center justify-center text-on-surface-variant text-xs">
            Nenhum vídeo
          </div>
        )}
      </div>

      <VideoFramePresetPicker
        value={framePreset}
        disabled={uploading || optimizing || linkBusy}
        onChange={onFramePresetChange}
      />

      <AdminMediaMetaBlock
        show={showAdminMediaMeta}
        kind="video"
        url={videoUrl || undefined}
        file={pendingFile}
        label={slot.label}
      />
      {showAdminMediaMeta && posterUrl ? (
        <AdminMediaMetaBlock
          show
          kind="image"
          url={posterUrl}
          label={`${slot.label} · capa`}
        />
      ) : null}

      <div className="flex flex-col gap-2">
        <div className="relative">
          <input
            type="url"
            value={linkDraft}
            onChange={(e) => setLinkDraft(e.target.value)}
            placeholder="Link do YouTube ou URL do vídeo (.mp4 / .webm / .mov)"
            disabled={uploading || optimizing || linkBusy}
            className="w-full rounded-lg border border-outline-variant/40 px-2.5 py-1.5 pr-9 text-xs bg-surface-container-lowest"
          />
          {linkBusy && (
            <Loader2
              className="absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 animate-spin text-primary"
              aria-hidden
            />
          )}
          {!linkBusy && linkDraft.trim() && (
            <Link2
              className="absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-outline"
              aria-hidden
            />
          )}
        </div>
        {linkErr && (
          <p className="text-[11px] text-error" role="alert">
            {linkErr}
          </p>
        )}
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        <input
          ref={inputRef}
          type="file"
          accept="video/mp4,video/webm,video/quicktime"
          onChange={(e) => {
            const file = e.target.files?.[0]
            if (file) onUpload(file)
            e.currentTarget.value = ''
          }}
          className="hidden"
          disabled={uploading || optimizing}
        />
        {optimizing && (
          <p className="text-[11px] text-on-surface-variant">
            Otimizando vídeo… {Math.round(optimizeProgress * 100)}%
          </p>
        )}
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading || optimizing}
          className="gradient-primary inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold text-on-primary hover:brightness-110 active:scale-[0.99] cursor-pointer disabled:opacity-50 sm:h-auto sm:w-auto"
        >
          {uploading || optimizing ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <Upload className="w-3.5 h-3.5" />
          )}
          {optimizing ? 'Otimizando…' : uploading ? 'Enviando…' : videoUrl ? 'Substituir' : 'Enviar vídeo'}
        </button>
        {videoUrl && (
          <button
            type="button"
            onClick={onDelete}
            disabled={uploading || optimizing}
            className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-on-surface-variant transition-colors hover:bg-error/10 hover:text-error active:scale-[0.99] cursor-pointer disabled:opacity-50 sm:h-auto sm:w-auto"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Remover
          </button>
        )}
      </div>
    </div>
  )
}
