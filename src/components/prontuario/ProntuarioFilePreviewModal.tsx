'use client'

import { useCallback, useEffect, useState } from 'react'
import { Download, FileText, Loader2, X } from 'lucide-react'
import { fetchProntuarioFileUrl } from '@/lib/prontuario/fetch-prontuario-file-url'

type PreviewFile = {
  id: string
  file_name: string
  file_path: string
  mime_type: string | null
}

function isPdf(mimeType: string | null, fileName: string): boolean {
  if (mimeType === 'application/pdf') return true
  return fileName.toLowerCase().endsWith('.pdf')
}

function isImage(mimeType: string | null): boolean {
  return Boolean(mimeType?.startsWith('image/'))
}

async function downloadFromUrl(url: string, fileName: string) {
  const res = await fetch(url)
  if (!res.ok) throw new Error('download failed')
  const blob = await res.blob()
  const objectUrl = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = objectUrl
  anchor.download = fileName
  anchor.click()
  URL.revokeObjectURL(objectUrl)
}

export function ProntuarioFilePreviewModal({
  file,
  onClose,
}: {
  file: PreviewFile | null
  onClose: () => void
}) {
  const [url, setUrl] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [downloading, setDownloading] = useState(false)

  const close = useCallback(() => onClose(), [onClose])

  useEffect(() => {
    if (!file) {
      setUrl(null)
      setError(null)
      return
    }

    let cancelled = false
    setLoading(true)
    setError(null)
    setUrl(null)

    void fetchProntuarioFileUrl(file.file_path).then(res => {
      if (cancelled) return
      setLoading(false)
      if (res.url) setUrl(res.url)
      else setError(res.error ?? 'Não foi possível abrir o arquivo.')
    })

    return () => {
      cancelled = true
    }
  }, [file])

  useEffect(() => {
    if (!file) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [file, close])

  if (!file) return null

  async function handleDownload() {
    if (!url) return
    setDownloading(true)
    try {
      await downloadFromUrl(url, file!.file_name)
    } catch {
      setError('Não foi possível baixar o arquivo.')
    } finally {
      setDownloading(false)
    }
  }

  const pdf = isPdf(file.mime_type, file.file_name)
  const image = isImage(file.mime_type)

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-inverse-surface/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="prontuario-file-preview-title"
    >
      <button
        type="button"
        className="absolute inset-0 cursor-default"
        aria-label="Fechar"
        onClick={close}
      />

      <div className="relative z-10 flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-3xl border border-outline-variant/40 bg-surface-container-lowest shadow-ambient sm:rounded-3xl">
        <div className="flex items-center gap-3 border-b border-outline-variant/30 px-4 py-3 sm:px-5">
          <div className="min-w-0 flex-1">
            <h2
              id="prontuario-file-preview-title"
              className="truncate text-sm font-semibold text-on-surface"
            >
              {file.file_name}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => void handleDownload()}
            disabled={!url || downloading}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-outline-variant/40 px-3 py-2 text-xs font-semibold text-on-surface transition-colors hover:bg-surface-container-high disabled:opacity-40"
          >
            {downloading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Download className="h-3.5 w-3.5" />
            )}
            Baixar
          </button>
          <button
            type="button"
            onClick={close}
            className="shrink-0 cursor-pointer rounded-xl p-2 text-on-surface-variant transition-colors hover:bg-surface-container-high hover:text-on-surface"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex min-h-[40vh] flex-1 items-center justify-center overflow-auto bg-surface-container/30 p-4 sm:min-h-[50vh]">
          {loading ? (
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          ) : error ? (
            <p className="text-sm text-error">{error}</p>
          ) : url && image ? (
            // eslint-disable-next-line @next/next/no-img-element -- signed URL from storage
            <img
              src={url}
              alt={file.file_name}
              className="max-h-[70vh] max-w-full rounded-lg object-contain"
            />
          ) : url && pdf ? (
            <iframe
              src={url}
              title={file.file_name}
              className="h-[70vh] w-full rounded-lg border border-outline-variant/30 bg-white"
            />
          ) : url ? (
            <div className="flex flex-col items-center gap-3 text-center">
              <FileText className="h-12 w-12 text-outline" />
              <p className="text-sm text-on-surface-variant">
                Pré-visualização indisponível para este tipo de arquivo.
              </p>
              <button
                type="button"
                onClick={() => void handleDownload()}
                disabled={downloading}
                className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary"
              >
                <Download className="h-4 w-4" />
                Baixar arquivo
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}
