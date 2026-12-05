'use client'

import { useRef, useState } from 'react'
import Image from 'next/image'
import { Loader2, Trash2, Upload, Link2, ImageIcon, AlertTriangle, X } from 'lucide-react'
import { useDeferredRouteRefresh } from '@/app/(b-dashboard)/b/dashboard/profile/useDeferredRouteRefresh'
import { getSignedUploadUrl } from '@/lib/actions/storage'
import { updateLandingLogoSlot } from '@/lib/actions/landingPage'
import type { LandingLogoLayout, LandingLogoSlot } from '@/lib/landing-types'
import { discardOrphanBusinessAsset } from '@/lib/storage/pending-business-asset-client'
import {
  BUSINESS_RASTER_CONTENT_TYPE,
  BUSINESS_RASTER_EXTENSION,
  prepareBusinessRasterUpload,
} from '@/lib/storage/prepare-business-raster-upload'

function isSvgUrl(u: string): boolean {
  return /\.svg(\?|#|$)/i.test(u)
}

type SlotConfig = {
  slot: LandingLogoSlot
  title: string
  description: string
}

const LOGO_SLOTS: SlotConfig[] = [
  {
    slot: 'header',
    title: 'Logo do cabeçalho',
    description: 'Barra fixa no topo da página. PNG ou SVG · quadrado 512×512 ou horizontal ~800×160.',
  },
  {
    slot: 'hero',
    title: 'Logo do início',
    description: 'Destaque central no topo da landing. PNG ou SVG · quadrado 512×512 ou horizontal ~800×160.',
  },
]

interface SlotProps {
  userId: string
  config: SlotConfig
  initialUrl: string | null
  initialLayout: LandingLogoLayout
  initialEnabled: boolean
}

function LandingLogoSlotForm({
  userId,
  config,
  initialUrl,
  initialLayout,
  initialEnabled,
}: SlotProps) {
  const refreshRoute = useDeferredRouteRefresh()
  const [url, setUrl] = useState(initialUrl ?? '')
  const [layout, setLayout] = useState<LandingLogoLayout>(initialLayout)
  const [enabled, setEnabled] = useState(initialEnabled)
  const [linkDraft, setLinkDraft] = useState('')
  const [uploading, setUploading] = useState(false)
  const [linkBusy, setLinkBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [removeConfirmOpen, setRemoveConfirmOpen] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  async function persist(patch: {
    logoUrl?: string | null
    layout?: LandingLogoLayout
    enabled?: boolean
  }) {
    const saved = await updateLandingLogoSlot({
      slot: config.slot,
      logoUrl: patch.logoUrl !== undefined ? patch.logoUrl : url.trim() === '' ? null : url.trim(),
      layout: patch.layout ?? layout,
      enabled: patch.enabled ?? enabled,
    })
    if (saved.error) throw new Error(saved.error)
    refreshRoute()
  }

  async function handleFile(file: File) {
    setError(null)
    const ext = file.name.split('.').pop()?.toLowerCase()
    const isSvg = file.type === 'image/svg+xml' || ext === 'svg'
    const isPng = file.type === 'image/png' || ext === 'png'

    if (!isSvg && !isPng) {
      setError('Envie apenas PNG ou SVG.')
      return
    }

    setUploading(true)
    let uploadedUrl: string | undefined
    try {
      if (isSvg) {
        if (file.size > 4 * 1024 * 1024) {
          throw new Error('SVG muito grande (máx. 4MB).')
        }
        const path = `${userId}/landing/logo-${config.slot}-${Date.now()}.svg`
        const upload = await getSignedUploadUrl('business-assets', path, { upsert: true })
        if ('error' in upload) throw new Error(upload.error)
        const res = await fetch(upload.signedUrl, {
          method: 'PUT',
          body: await file.text(),
          headers: { 'Content-Type': 'image/svg+xml' },
        })
        if (!res.ok) throw new Error('Falha no envio do arquivo.')
        uploadedUrl = upload.publicUrl
      } else {
        const prepared = await prepareBusinessRasterUpload(file, 'logo')
        if (!prepared.ok) throw new Error(prepared.error)
        const path = `${userId}/landing/logo-${config.slot}-${Date.now()}.${BUSINESS_RASTER_EXTENSION}`
        const upload = await getSignedUploadUrl('business-assets', path, { upsert: true })
        if ('error' in upload) throw new Error(upload.error)
        const res = await fetch(upload.signedUrl, {
          method: 'PUT',
          body: prepared.file,
          headers: { 'Content-Type': BUSINESS_RASTER_CONTENT_TYPE },
        })
        if (!res.ok) throw new Error('Falha no envio do arquivo.')
        uploadedUrl = upload.publicUrl
      }

      await persist({ logoUrl: uploadedUrl, enabled: true })
      setUrl(uploadedUrl)
      setEnabled(true)
    } catch (e) {
      if (uploadedUrl) discardOrphanBusinessAsset(uploadedUrl)
      setError(e instanceof Error ? e.message : 'Erro no upload.')
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  async function handleApplyLink() {
    const trimmed = linkDraft.trim()
    if (!trimmed) return
    setError(null)
    setLinkBusy(true)
    try {
      await persist({ logoUrl: trimmed, enabled: true })
      setUrl(trimmed)
      setEnabled(true)
      setLinkDraft('')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao salvar URL.')
    } finally {
      setLinkBusy(false)
    }
  }

  async function confirmRemoveLogo() {
    setRemoveConfirmOpen(false)
    setError(null)
    try {
      await persist({ logoUrl: null })
      setUrl('')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao remover logo.')
    }
  }

  async function handleLayoutChange(next: LandingLogoLayout) {
    setLayout(next)
    setError(null)
    try {
      await persist({ layout: next })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Erro ao salvar formato.')
    }
  }

  async function handleEnabledChange(next: boolean) {
    setEnabled(next)
    setError(null)
    try {
      await persist({ enabled: next })
    } catch (e) {
      setEnabled(!next)
      setError(e instanceof Error ? e.message : 'Erro ao salvar exibição.')
    }
  }

  const busy = uploading || linkBusy

  return (
    <div className="border-b border-outline-variant/30 pb-6 mb-6 space-y-4 last:mb-0 last:border-b-0 last:pb-0">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-widest text-outline mb-1">{config.title}</p>
          <p className="text-xs text-on-surface-variant">{config.description}</p>
        </div>
        <label className="inline-flex cursor-pointer items-center gap-2 shrink-0">
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => void handleEnabledChange(e.target.checked)}
            disabled={busy}
            className="h-4 w-4 rounded border-outline-variant/60 text-primary cursor-pointer"
          />
          <span className="text-xs font-semibold text-on-surface">Exibir na página</span>
        </label>
      </div>

      <div className="flex flex-col sm:flex-row gap-4">
        <div
          className={[
            'relative rounded-xl overflow-hidden bg-surface-container border border-outline-variant/30 shrink-0 flex items-center justify-center',
            layout === 'horizontal' ? 'w-full max-w-[280px] h-[72px]' : 'w-[120px] h-[120px]',
            !enabled ? 'opacity-50' : '',
          ].join(' ')}
        >
          {url ? (
            isSvgUrl(url) ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={url} alt={`Prévia — ${config.title}`} className="max-w-full max-h-full object-contain p-2" />
            ) : (
              <Image
                src={url}
                alt={`Prévia — ${config.title}`}
                width={layout === 'horizontal' ? 260 : 112}
                height={layout === 'horizontal' ? 64 : 112}
                className="max-w-full max-h-full object-contain p-2"
                unoptimized
              />
            )
          ) : (
            <div className="flex flex-col items-center justify-center gap-1.5 text-on-surface-variant px-3 text-center">
              <ImageIcon className="w-7 h-7 opacity-50" />
              <span className="text-[10px]">Nenhum logo — usa foto do perfil se ambos estiverem vazios</span>
            </div>
          )}
        </div>

        <div className="flex-1 min-w-0 space-y-3">
          <fieldset disabled={!enabled}>
            <legend className="text-[11px] font-semibold text-on-surface mb-2">Formato</legend>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  { id: 'square' as const, label: 'Quadrado' },
                  { id: 'horizontal' as const, label: 'Horizontal' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => void handleLayoutChange(opt.id)}
                  disabled={busy || !enabled}
                  aria-pressed={layout === opt.id}
                  className={[
                    'px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors border',
                    layout === opt.id
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-outline-variant/50 text-on-surface-variant hover:border-primary/40',
                  ].join(' ')}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </fieldset>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="url"
              value={linkDraft}
              onChange={(e) => setLinkDraft(e.target.value)}
              placeholder="https://… (.png ou .svg)"
              disabled={busy || !enabled}
              className="flex-1 min-w-0 rounded-lg border border-outline-variant/40 px-2.5 py-1.5 text-xs bg-surface-container-lowest disabled:opacity-60"
            />
            <button
              type="button"
              onClick={() => void handleApplyLink()}
              disabled={busy || !enabled || !linkDraft.trim()}
              className="inline-flex items-center justify-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-lg border border-outline-variant/50 text-on-surface hover:bg-surface-container-high/60 cursor-pointer disabled:opacity-50 shrink-0"
            >
              {linkBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Link2 className="w-3.5 h-3.5" />}
              URL
            </button>
          </div>

          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/svg+xml,.png,.svg"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0]
              if (f) void handleFile(f)
            }}
          />

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={busy || !enabled}
              className="inline-flex items-center gap-2 text-xs font-bold px-3 py-2 rounded-xl border border-outline-variant/50 hover:bg-surface-container-high/60 cursor-pointer disabled:opacity-50"
            >
              {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
              Enviar arquivo
            </button>
            {url && (
              <button
                type="button"
                onClick={() => setRemoveConfirmOpen(true)}
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-error transition-colors hover:bg-error/5 hover:underline cursor-pointer disabled:opacity-50"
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
          aria-labelledby={`logo-remove-title-${config.slot}`}
        >
          <button
            type="button"
            className="absolute inset-0 cursor-pointer bg-black/50"
            aria-label="Fechar"
            onClick={() => setRemoveConfirmOpen(false)}
          />
          <div className="relative z-10 w-full max-w-md rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-5 shadow-xl dark:bg-surface-container-lowest">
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
                <h3 id={`logo-remove-title-${config.slot}`} className="text-base font-bold text-on-surface">
                  Remover logo?
                </h3>
                <p className="mt-1 text-sm text-on-surface-variant">
                  O logo deixará de aparecer nesta posição na página pública.
                </p>
              </div>
            </div>
            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setRemoveConfirmOpen(false)}
                className="inline-flex h-11 w-full items-center justify-center rounded-xl border border-outline-variant/50 px-4 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-container-high cursor-pointer sm:h-10 sm:w-auto"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => void confirmRemoveLogo()}
                disabled={busy}
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-error px-4 text-sm font-semibold text-on-error transition-opacity hover:opacity-90 active:scale-[0.99] cursor-pointer disabled:opacity-50 sm:h-10 sm:w-auto"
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

interface Props {
  userId: string
  initialHeaderUrl: string | null
  initialHeaderLayout: LandingLogoLayout
  initialHeaderEnabled: boolean
  initialHeroUrl: string | null
  initialHeroLayout: LandingLogoLayout
  initialHeroEnabled: boolean
}

export function LandingLogoForm({
  userId,
  initialHeaderUrl,
  initialHeaderLayout,
  initialHeaderEnabled,
  initialHeroUrl,
  initialHeroLayout,
  initialHeroEnabled,
}: Props) {
  return (
    <div className="space-y-0">
      <LandingLogoSlotForm
        userId={userId}
        config={LOGO_SLOTS[0]}
        initialUrl={initialHeaderUrl}
        initialLayout={initialHeaderLayout}
        initialEnabled={initialHeaderEnabled}
      />
      <LandingLogoSlotForm
        userId={userId}
        config={LOGO_SLOTS[1]}
        initialUrl={initialHeroUrl}
        initialLayout={initialHeroLayout}
        initialEnabled={initialHeroEnabled}
      />
    </div>
  )
}
