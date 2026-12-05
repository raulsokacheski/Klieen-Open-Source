'use client'

import { useEffect, useState } from 'react'
import { Check, Copy, Download, FileImage, FileType2 } from 'lucide-react'
import { useTheme } from '@/components/ThemeProvider'
import {
  downloadKlieenPublicQr,
  generateKlieenPublicQrDataUrl,
  getPublicBookingUrl,
  type KlieenPublicQrFormat,
  type KlieenPublicQrTheme,
} from '@/lib/klieen-public-qr'

type Props = {
  slug: string
  /** Layout compacto para modal da topbar. */
  variant?: 'sidebar' | 'modal' | 'inline' | 'embedded'
  className?: string
}

function QrPlaceholder({ theme }: { theme: KlieenPublicQrTheme }) {
  return (
    <div
      className={`flex h-full w-full animate-pulse items-center justify-center rounded-lg ${
        theme === 'dark' ? 'bg-surface-container' : 'bg-[#F3FAFB]'
      }`}
      aria-hidden
    >
      <div
        className={`h-16 w-16 rounded-xl ${
          theme === 'dark' ? 'bg-primary/25' : 'bg-[#005061]/15'
        }`}
      />
    </div>
  )
}

function QrImage({
  qrDataUrl,
  theme,
}: {
  qrDataUrl: string | null
  theme: KlieenPublicQrTheme
}) {
  if (!qrDataUrl) return <QrPlaceholder theme={theme} />
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={qrDataUrl}
      alt="QR Code da página pública"
      className="h-full w-full rounded-lg object-contain"
    />
  )
}

export function PublicPageQrBlock({ slug, variant = 'sidebar', className = '' }: Props) {
  const { theme: appTheme, mounted } = useTheme()
  const qrTheme: KlieenPublicQrTheme = mounted && appTheme === 'dark' ? 'dark' : 'light'

  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [downloading, setDownloading] = useState<KlieenPublicQrFormat | null>(null)

  useEffect(() => {
    let cancelled = false
    setQrDataUrl(null)
    generateKlieenPublicQrDataUrl(getPublicBookingUrl(slug), { theme: qrTheme })
      .then((dataUrl) => {
        if (!cancelled) setQrDataUrl(dataUrl)
      })
      .catch(() => {
        if (!cancelled) setError('Não foi possível gerar o QR Code.')
      })

    return () => {
      cancelled = true
    }
  }, [slug, qrTheme])

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(getPublicBookingUrl(slug))
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      /* clipboard indisponível */
    }
  }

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
  const canDownload = Boolean(qrDataUrl) || busy

  const modalActionBtnClass =
    'inline-flex min-h-[44px] w-full cursor-pointer touch-manipulation items-center justify-center gap-1.5 rounded-xl border border-primary/25 px-3 py-2.5 text-sm font-semibold text-primary transition-colors hover:bg-primary/10'

  const copyLinkButton =
    variant === 'modal' ? (
      <button type="button" onClick={handleCopyLink} className={modalActionBtnClass}>
        {copied ? (
          <Check className="h-4 w-4" aria-hidden />
        ) : (
          <Copy className="h-4 w-4" aria-hidden />
        )}
        {copied ? 'Copiado!' : 'Copiar link'}
      </button>
    ) : null

  const downloadButtons =
    canDownload ? (
      <div className={variant === 'modal' ? 'mt-4 space-y-2' : 'mt-3 space-y-2'}>
        <button
          type="button"
          onClick={() => handleDownload('png')}
          disabled={busy}
          className={
            variant === 'modal'
              ? 'inline-flex min-h-[44px] w-full cursor-pointer touch-manipulation items-center justify-center gap-1.5 rounded-xl bg-primary px-3 py-2.5 text-sm font-semibold text-on-primary transition-colors hover:bg-primary/90 disabled:cursor-wait disabled:opacity-70'
              : 'inline-flex w-full cursor-pointer touch-manipulation items-center justify-center gap-1.5 rounded-xl bg-primary px-3 py-2.5 text-xs font-semibold text-on-primary transition-colors hover:bg-primary/90 active:scale-[0.99] disabled:cursor-wait disabled:opacity-70'
          }
        >
          <FileImage className={variant === 'modal' ? 'h-4 w-4' : 'h-3.5 w-3.5'} aria-hidden />
          {downloading === 'png'
            ? 'Baixando PNG…'
            : 'Baixar PNG (alta qualidade)'}
        </button>
        <button
          type="button"
          onClick={() => handleDownload('svg')}
          disabled={busy}
          className={
            variant === 'modal'
              ? 'inline-flex min-h-[44px] w-full cursor-pointer touch-manipulation items-center justify-center gap-1.5 rounded-xl border border-primary/25 px-3 py-2.5 text-sm font-semibold text-primary transition-colors hover:bg-primary/10 disabled:cursor-wait disabled:opacity-70'
              : 'inline-flex w-full cursor-pointer touch-manipulation items-center justify-center gap-1.5 rounded-xl border border-primary/25 px-3 py-2 text-xs font-semibold text-primary transition-colors hover:bg-primary/10 disabled:cursor-wait disabled:opacity-70'
          }
        >
          <FileType2 className={variant === 'modal' ? 'h-4 w-4' : 'h-3.5 w-3.5'} aria-hidden />
          {downloading === 'svg' ? 'Baixando SVG…' : 'Baixar SVG (gráfica)'}
        </button>
      </div>
    ) : null

  const compactDownload =
    canDownload ? (
      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          onClick={() => handleDownload('png')}
          disabled={busy}
          className="inline-flex h-9 w-9 cursor-pointer touch-manipulation items-center justify-center rounded-xl bg-primary text-on-primary transition-colors hover:bg-primary/90 disabled:cursor-wait disabled:opacity-70"
          aria-label="Baixar QR Code em PNG alta qualidade"
          title="PNG alta qualidade"
        >
          <Download className="h-4 w-4" aria-hidden />
        </button>
        <button
          type="button"
          onClick={() => handleDownload('svg')}
          disabled={busy}
          className="inline-flex h-9 w-9 cursor-pointer touch-manipulation items-center justify-center rounded-xl border border-primary/30 text-primary transition-colors hover:bg-primary/10 disabled:cursor-wait disabled:opacity-70"
          aria-label="Baixar QR Code em SVG para gráfica"
          title="SVG para gráfica"
        >
          <FileType2 className="h-4 w-4" aria-hidden />
        </button>
      </div>
    ) : (
      <span
        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary/20"
        aria-hidden
      />
    )

  const qrFrame = (
    <div
      className={`rounded-xl border p-3 ${
        qrTheme === 'dark'
          ? 'border-outline-variant/40 bg-surface-container'
          : 'border-primary/15 bg-[#F3FAFB]'
      }`}
    >
      <div className="relative aspect-square w-full">
        <QrImage qrDataUrl={qrDataUrl} theme={qrTheme} />
      </div>
    </div>
  )

  if (variant === 'embedded') {
    return (
      <div
        className={`flex min-w-0 items-center gap-3 border-0 bg-transparent px-4 py-3.5 shadow-none sm:px-5 sm:py-4 ${className}`.trim()}
      >
        <div
          className={`h-11 w-11 shrink-0 overflow-hidden rounded-xl border p-1.5 ${
            qrTheme === 'dark'
              ? 'border-outline-variant/40 bg-surface-container'
              : 'border-primary/15 bg-surface-container-low'
          }`}
        >
          <QrImage qrDataUrl={qrDataUrl} theme={qrTheme} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-bold uppercase tracking-wider text-primary">QR Code</p>
          {error ? (
            <p className="truncate text-xs text-error">{error}</p>
          ) : (
            <p className="truncate font-mono text-xs text-on-surface-variant">/{slug}</p>
          )}
        </div>
        {compactDownload}
      </div>
    )
  }

  if (variant === 'inline') {
    return (
      <div
        className={`flex items-center gap-2 rounded-xl border border-primary/20 bg-gradient-to-r from-[#F3FAFB] to-surface-container-lowest px-2.5 py-2 shadow-sm dark:from-primary-container/40 dark:to-surface-container ${className}`.trim()}
      >
        <div
          className={`h-10 w-10 shrink-0 overflow-hidden rounded-lg border p-1 ${
            qrTheme === 'dark'
              ? 'border-outline-variant/40 bg-surface-container'
              : 'border-primary/15 bg-[#F3FAFB]'
          }`}
        >
          <QrImage qrDataUrl={qrDataUrl} theme={qrTheme} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-bold uppercase tracking-wider text-primary">QR Code</p>
          {error ? (
            <p className="truncate text-[10px] text-error">{error}</p>
          ) : (
            <p className="truncate text-[10px] text-on-surface-variant">/{slug}</p>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {canDownload ? (
            <>
              <button
                type="button"
                onClick={() => handleDownload('png')}
                disabled={busy}
                className="inline-flex h-8 w-8 shrink-0 cursor-pointer touch-manipulation items-center justify-center rounded-lg bg-primary text-on-primary transition-colors hover:bg-primary/90 disabled:cursor-wait disabled:opacity-70"
                aria-label="Baixar QR Code em PNG alta qualidade"
                title="PNG alta qualidade"
              >
                <Download className="h-3.5 w-3.5" aria-hidden />
              </button>
              <button
                type="button"
                onClick={() => handleDownload('svg')}
                disabled={busy}
                className="inline-flex h-8 w-8 shrink-0 cursor-pointer touch-manipulation items-center justify-center rounded-lg border border-primary/30 text-primary transition-colors hover:bg-primary/10 disabled:cursor-wait disabled:opacity-70"
                aria-label="Baixar QR Code em SVG para gráfica"
                title="SVG para gráfica"
              >
                <FileType2 className="h-3.5 w-3.5" aria-hidden />
              </button>
            </>
          ) : (
            <span
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/30"
              aria-hidden
            />
          )}
        </div>
      </div>
    )
  }

  if (variant === 'modal') {
    return (
      <div className={className}>
        {qrFrame}
        {error ? (
          <p className="mt-2 text-center text-xs text-error">{error}</p>
        ) : (
          <p className="mt-3 truncate text-center text-[11px] text-on-surface-variant">/{slug}</p>
        )}
        {downloadButtons}
        {copyLinkButton ? <div className="mt-3">{copyLinkButton}</div> : null}
      </div>
    )
  }

  return (
    <div
      className={`rounded-3xl border border-primary/20 bg-gradient-to-b from-[#F3FAFB] to-surface-container-lowest px-4 py-4 shadow-[0_8px_20px_rgba(0,80,97,0.07)] dark:from-primary-container/35 dark:to-surface-container dark:shadow-none sm:px-5 ${className}`.trim()}
    >
      <p className="mb-3 text-[11px] font-bold uppercase tracking-[0.18em] text-primary">QR Code</p>
      {qrFrame}
      {error ? (
        <p className="mt-2 text-xs text-error">{error}</p>
      ) : (
        <p className="mt-2 truncate text-[11px] text-on-surface-variant">/{slug}</p>
      )}
      {downloadButtons}
    </div>
  )
}
