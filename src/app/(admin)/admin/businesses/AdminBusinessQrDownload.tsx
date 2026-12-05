'use client'

import { useEffect, useRef, useState } from 'react'
import { ExternalLink, FileImage, FileType2, QrCode, X } from 'lucide-react'
import {
  downloadKlieenPublicQr,
  generateKlieenPublicQrDataUrl,
  getPublicBookingUrl,
  type KlieenPublicQrFormat,
} from '@/lib/klieen-public-qr'

type Props = {
  slug: string
}

export function AdminBusinessQrDownload({ slug }: Props) {
  const [open, setOpen] = useState(false)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [downloading, setDownloading] = useState<KlieenPublicQrFormat | null>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    let cancelled = false
    setPreviewUrl(null)
    setError(null)
    generateKlieenPublicQrDataUrl(getPublicBookingUrl(slug), { theme: 'light' })
      .then((url) => {
        if (!cancelled) setPreviewUrl(url)
      })
      .catch(() => {
        if (!cancelled) setError('Não foi possível gerar o QR Code.')
      })
    return () => {
      cancelled = true
    }
  }, [open, slug])

  useEffect(() => {
    if (!open) return
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false)
    }
    function onPointer(e: MouseEvent) {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onPointer)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onPointer)
    }
  }, [open])

  async function handleDownload(format: KlieenPublicQrFormat) {
    if (downloading) return
    setDownloading(format)
    setError(null)
    try {
      await downloadKlieenPublicQr(slug, format)
    } catch {
      setError('Não foi possível baixar o QR Code.')
    } finally {
      setDownloading(null)
    }
  }

  const busy = downloading !== null

  return (
    <div className="relative" ref={panelRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title="Baixar QR Code do cliente"
        aria-expanded={open}
        aria-haspopup="dialog"
        className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-outline-variant/30 bg-surface-container-high text-on-surface-variant transition hover:border-primary/30 hover:text-primary"
      >
        <QrCode className="h-4 w-4" aria-hidden />
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label={`QR Code de /${slug}`}
          className="absolute right-0 z-30 mt-2 w-64 rounded-2xl border border-outline-variant/25 bg-surface-container-lowest p-3 shadow-lg dark:bg-surface-container"
        >
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-[10px] font-bold uppercase tracking-wider text-primary">
              QR do cliente
            </p>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg text-outline hover:bg-surface-container-high hover:text-on-surface"
              aria-label="Fechar"
            >
              <X className="h-3.5 w-3.5" aria-hidden />
            </button>
          </div>

          <div className="overflow-hidden rounded-xl border border-primary/15 bg-[#F3FAFB] p-2">
            {previewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={previewUrl}
                alt={`QR Code /${slug}`}
                className="aspect-square w-full object-contain"
              />
            ) : (
              <div className="flex aspect-square w-full animate-pulse items-center justify-center rounded-lg bg-[#F3FAFB]">
                <div className="h-12 w-12 rounded-xl bg-[#005061]/15" />
              </div>
            )}
          </div>

          <p className="mt-2 truncate font-mono text-[11px] text-on-surface-variant">/{slug}</p>

          {error ? <p className="mt-1 text-xs text-error">{error}</p> : null}

          <div className="mt-3 space-y-1.5">
            <button
              type="button"
              onClick={() => handleDownload('png')}
              disabled={busy || !previewUrl}
              className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-xs font-semibold text-on-primary transition hover:bg-primary/90 disabled:cursor-wait disabled:opacity-70"
            >
              <FileImage className="h-3.5 w-3.5" aria-hidden />
              {downloading === 'png' ? 'Baixando…' : 'PNG alta qualidade'}
            </button>
            <button
              type="button"
              onClick={() => handleDownload('svg')}
              disabled={busy || !previewUrl}
              className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-primary/25 px-3 py-2 text-xs font-semibold text-primary transition hover:bg-primary/10 disabled:cursor-wait disabled:opacity-70"
            >
              <FileType2 className="h-3.5 w-3.5" aria-hidden />
              {downloading === 'svg' ? 'Baixando…' : 'SVG para gráfica'}
            </button>
            <a
              href={`/${slug}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-[11px] font-medium text-on-surface-variant transition hover:text-primary"
            >
              <ExternalLink className="h-3 w-3" aria-hidden />
              Abrir página pública
            </a>
          </div>
        </div>
      ) : null}
    </div>
  )
}
