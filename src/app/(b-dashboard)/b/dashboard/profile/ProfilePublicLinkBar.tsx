'use client'

import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, Copy, ExternalLink, Link2, Pencil, QrCode, X } from 'lucide-react'
import { PublicPageQrBlock } from '@/components/dashboard/PublicPageQrBlock'
import { SlugEditor } from './SlugEditor'

function parsePublicLinkDisplay(publicUrl: string, slug: string) {
  try {
    const url = new URL(publicUrl)
    const path = url.pathname.replace(/\/$/, '') || `/${slug}`
    return { host: url.host, path, href: publicUrl }
  } catch {
    return { host: '', path: `/${slug}`, href: publicUrl }
  }
}

const actionBtnClass =
  'inline-flex h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-outline-variant/50 bg-surface-container-low px-3 text-xs font-semibold text-on-surface transition-colors hover:bg-surface-container-high active:scale-[0.99] sm:flex-none sm:px-4'

export function ProfilePublicLinkBar({
  slug,
  publicUrl,
}: {
  slug: string
  publicUrl: string
}) {
  const [copied, setCopied] = useState(false)
  const [editingSlug, setEditingSlug] = useState(false)
  const [qrOpen, setQrOpen] = useState(false)
  const [qrPortalReady, setQrPortalReady] = useState(false)

  const link = parsePublicLinkDisplay(publicUrl, slug)

  useEffect(() => {
    setQrPortalReady(true)
  }, [])

  useEffect(() => {
    if (!qrOpen) return
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setQrOpen(false)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [qrOpen])

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(publicUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      /* clipboard indisponível */
    }
  }

  return (
    <>
      <section
        aria-label="Link público de agendamento"
        className="rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-4 shadow-sm sm:p-5"
      >
        <p className="mb-3 text-[10px] font-bold uppercase tracking-wider text-outline">
          Link de agendamento
        </p>

        <a
          href={link.href}
          target="_blank"
          rel="noopener noreferrer"
          className="group flex min-w-0 cursor-pointer items-center gap-2.5 rounded-xl border border-outline-variant/35 bg-surface-container px-3 py-3 transition-colors hover:border-primary/30 hover:bg-surface-container-high sm:px-4"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Link2 className="h-4 w-4" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate font-mono text-sm text-on-surface">
              <span className="text-on-surface-variant">{link.host}</span>
              <span className="font-semibold text-on-surface">{link.path}</span>
            </span>
          </span>
          <ExternalLink
            className="h-4 w-4 shrink-0 text-outline transition-colors group-hover:text-primary"
            aria-hidden
          />
        </a>

        <div className="mt-3 flex flex-wrap gap-2">
          <button type="button" onClick={handleCopy} className={actionBtnClass}>
            {copied ? (
              <Check className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden />
            ) : (
              <Copy className="h-3.5 w-3.5 shrink-0 text-outline" aria-hidden />
            )}
            {copied ? 'Copiado!' : 'Copiar link'}
          </button>
          <button
            type="button"
            onClick={() => setEditingSlug((open) => !open)}
            className={[
              actionBtnClass,
              editingSlug ? 'border-primary/40 bg-primary/8 text-primary' : '',
            ].join(' ')}
            aria-expanded={editingSlug}
          >
            <Pencil className="h-3.5 w-3.5 shrink-0" aria-hidden />
            {editingSlug ? 'Fechar editor' : 'Editar URL'}
          </button>
          <button type="button" onClick={() => setQrOpen(true)} className={actionBtnClass}>
            <QrCode className="h-3.5 w-3.5 shrink-0 text-outline" aria-hidden />
            QR Code
          </button>
        </div>

        {editingSlug ? (
          <div className="mt-4 border-t border-outline-variant/25 pt-4">
            <SlugEditor
              currentSlug={slug}
              startEditing
              onEditingChange={setEditingSlug}
            />
          </div>
        ) : null}
      </section>

      {qrOpen && qrPortalReady
        ? createPortal(
            <div
              className="fixed inset-0 z-[70] flex items-center justify-center overscroll-contain bg-black/60 p-4 backdrop-blur-sm"
              role="dialog"
              aria-modal="true"
              aria-labelledby="profile-public-qr-title"
              onClick={(event) => {
                if (event.target === event.currentTarget) setQrOpen(false)
              }}
            >
              <div
                className="relative w-full max-w-xs rounded-3xl border border-outline-variant/50 bg-surface-container-lowest p-5 pb-[max(1.25rem,env(safe-area-inset-bottom,0px))] shadow-2xl"
                onClick={(event) => event.stopPropagation()}
              >
                <button
                  type="button"
                  onClick={() => setQrOpen(false)}
                  className="absolute right-3 top-3 cursor-pointer rounded-xl p-1.5 text-on-surface-variant transition-colors hover:bg-surface-container-high"
                  aria-label="Fechar"
                >
                  <X className="h-5 w-5" />
                </button>

                <h2 id="profile-public-qr-title" className="mb-1 text-center text-base font-bold text-on-surface">
                  QR Code
                </h2>
                <p className="mb-4 text-center text-xs text-on-surface-variant">
                  Compartilhe ou imprima para recepção e materiais
                </p>

                <PublicPageQrBlock slug={slug} variant="modal" />

                <a
                  href={publicUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-4 inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-outline-variant/50 px-3 py-2.5 text-sm font-semibold text-primary transition-colors hover:bg-primary/8"
                >
                  <ExternalLink className="h-4 w-4" aria-hidden />
                  Abrir página
                </a>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  )
}
