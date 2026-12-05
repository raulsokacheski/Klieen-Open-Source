'use client'

import { useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { Loader2, Trash2, Upload } from 'lucide-react'
import {
  clearMobileAppRelease,
  finalizeMobileAppReleaseUpload,
  prepareMobileAppReleaseUpload,
} from '@/lib/actions/mobile-app-release'
import {
  APP_RELEASE_MAX_BYTES,
  formatAppReleaseFileSize,
  type MobileAppReleaseCurrent,
} from '@/lib/mobile-app-release'

type Props = {
  current: MobileAppReleaseCurrent | null
}

function updatedLabel(iso: string) {
  return new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function AppMobileReleaseForm({ current }: Props) {
  const router = useRouter()
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)
  const [isUploading, setIsUploading] = useState(false)
  const [isClearing, startClear] = useTransition()

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)
    setSuccess(null)

    const form = e.currentTarget
    const formData = new FormData(form)
    const version = String(formData.get('version') ?? '')
    const notes = String(formData.get('notes') ?? '')
    const file = formData.get('apk')

    if (!(file instanceof File) || file.size === 0) {
      setError('Selecione um arquivo .apk.')
      return
    }
    if (!file.name.toLowerCase().endsWith('.apk')) {
      setError('Envie apenas arquivos .apk.')
      return
    }
    if (file.size > APP_RELEASE_MAX_BYTES) {
      setError('O APK deve ter no máximo 50 MB.')
      return
    }

    setIsUploading(true)
    try {
      const prepared = await prepareMobileAppReleaseUpload({
        version,
        fileName: file.name,
        fileSize: file.size,
      })
      if ('error' in prepared) {
        setError(prepared.error)
        return
      }

      const putRes = await fetch(prepared.signedUrl, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/vnd.android.package-archive',
          'x-upsert': 'true',
        },
        body: file,
      })
      if (!putRes.ok) {
        console.error('[AppMobileReleaseForm] PUT failed', putRes.status)
        setError('Falha ao enviar o APK. Tente novamente.')
        return
      }

      const finalized = await finalizeMobileAppReleaseUpload({
        version,
        notes,
        fileName: file.name,
        fileSize: file.size,
        storagePath: prepared.storagePath,
      })
      if ('error' in finalized) {
        setError(finalized.error)
        return
      }

      setSuccess('APK publicado. A página /app já aponta para esta versão.')
      form.reset()
      router.refresh()
    } catch {
      setError('Não foi possível publicar o APK. Tente novamente.')
    } finally {
      setIsUploading(false)
    }
  }

  function handleClear() {
    if (!current) return
    if (!window.confirm('Remover o APK atual? A página /app ficará como “em breve”.')) return

    setError(null)
    setSuccess(null)
    startClear(async () => {
      const result = await clearMobileAppRelease()
      if ('error' in result) {
        setError(result.error)
        return
      }
      setSuccess('Versão removida.')
      router.refresh()
    })
  }

  const busy = isUploading || isClearing

  return (
    <div className="space-y-6">
      {current ? (
        <div className="rounded-2xl bg-surface-container-low p-4 sm:p-5 dark:bg-surface-container">
          <p className="text-xs font-extrabold uppercase tracking-widest text-outline">APK atual</p>
          <p className="mt-1 text-lg font-bold tabular-nums text-on-surface">v{current.version}</p>
          <p className="mt-1 text-xs text-outline">
            {formatAppReleaseFileSize(current.file_size_bytes)} · {current.file_name} ·{' '}
            {updatedLabel(current.updated_at)}
          </p>
          {current.notes ? (
            <p className="mt-3 whitespace-pre-wrap text-sm text-on-surface-variant">{current.notes}</p>
          ) : null}
          <div className="mt-4 flex flex-wrap gap-2">
            <a
              href="/app"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-10 cursor-pointer items-center justify-center rounded-xl border border-outline-variant/40 px-4 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-container-high"
            >
              Abrir /app
            </a>
            <button
              type="button"
              onClick={handleClear}
              disabled={busy}
              className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-xl border border-error/30 px-4 text-sm font-semibold text-error transition-colors hover:bg-error/5 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isClearing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
              Remover
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-outline-variant/50 px-4 py-6 text-sm text-on-surface-variant">
          Nenhum APK publicado. A página pública mostra “App em breve”.
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-5 rounded-2xl bg-surface-container-low p-4 sm:p-5 dark:bg-surface-container">
        <div>
          <h2 className="text-base font-bold text-on-surface">Publicar novo APK</h2>
          <p className="mt-1 text-xs text-outline">
            O arquivo anterior é substituído. Máximo 50 MB · somente .apk
          </p>
        </div>

        {error ? (
          <div className="rounded-xl border border-error/30 bg-error-container/30 px-4 py-3 text-sm text-error">
            {error}
          </div>
        ) : null}
        {success ? (
          <div className="rounded-xl border border-primary/30 bg-primary/10 px-4 py-3 text-sm text-primary">
            {success}
          </div>
        ) : null}

        <div className="space-y-1.5">
          <label htmlFor="version" className="text-sm font-semibold text-on-surface">
            Versão <span className="text-error">*</span>
          </label>
          <input
            id="version"
            name="version"
            required
            maxLength={40}
            placeholder="Ex.: 1.0.3"
            disabled={busy}
            className="h-11 w-full rounded-xl border border-outline-variant/40 bg-surface px-4 text-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary/40 disabled:opacity-60"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="notes" className="text-sm font-semibold text-on-surface">
            Notas (opcional)
          </label>
          <textarea
            id="notes"
            name="notes"
            rows={3}
            maxLength={2000}
            placeholder="O que mudou nesta versão…"
            disabled={busy}
            className="w-full rounded-xl border border-outline-variant/40 bg-surface px-4 py-2.5 text-sm text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary/40 disabled:opacity-60"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="apk" className="text-sm font-semibold text-on-surface">
            Arquivo APK <span className="text-error">*</span>
          </label>
          <input
            id="apk"
            name="apk"
            type="file"
            accept=".apk,application/vnd.android.package-archive"
            required
            disabled={busy}
            className="block w-full cursor-pointer text-sm text-on-surface file:mr-3 file:cursor-pointer file:rounded-lg file:border-0 file:bg-primary/10 file:px-3 file:py-2 file:text-sm file:font-semibold file:text-primary disabled:opacity-60"
          />
        </div>

        <button
          type="submit"
          disabled={busy}
          className="inline-flex h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
        >
          {isUploading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Upload className="h-4 w-4" />
          )}
          {isUploading ? 'Enviando…' : 'Publicar APK'}
        </button>
      </form>
    </div>
  )
}
