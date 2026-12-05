'use client'

import { useEffect, useState } from 'react'
import {
  inspectImageFile,
  inspectImageUrl,
  inspectVideoFile,
  inspectVideoUrl,
  type LandingMediaInspection,
} from '@/lib/inspectLandingMedia'

interface Props {
  show: boolean
  kind: 'image' | 'video'
  url?: string | null
  /** Arquivo local (ex.: logo recém-selecionado) — tem prioridade sobre URL. */
  file?: File | null
  label?: string
}

function formatDuration(sec: number | null): string {
  if (sec == null || !Number.isFinite(sec) || sec <= 0) return ''
  if (sec < 60) return `${Math.round(sec)}s`
  const m = Math.floor(sec / 60)
  const s = Math.round(sec % 60)
  return `${m}m ${s}s`
}

export function AdminMediaMetaBlock({ show, kind, url, file, label }: Props) {
  const [info, setInfo] = useState<LandingMediaInspection | null>(null)
  const [loading, setLoading] = useState(false)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    if (!show) {
      setInfo(null)
      setFailed(false)
      return
    }

    let cancelled = false

    async function run() {
      setLoading(true)
      setFailed(false)
      setInfo(null)
      try {
        let result: LandingMediaInspection
        if (file) {
          result = kind === 'video' ? await inspectVideoFile(file) : await inspectImageFile(file)
        } else if (url?.trim()) {
          result =
            kind === 'video'
              ? await inspectVideoUrl(url.trim())
              : await inspectImageUrl(url.trim())
        } else {
          return
        }
        if (!cancelled) setInfo(result)
      } catch {
        if (!cancelled) setFailed(true)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }

    void run()
    return () => {
      cancelled = true
    }
  }, [show, kind, url, file])

  if (!show) return null
  if (!url?.trim() && !file) return null

  return (
    <div
      className="rounded-lg border border-amber-500/35 bg-amber-500/8 px-2.5 py-2 text-[10px] font-mono text-on-surface-variant space-y-1"
      aria-label={label ?? 'Metadados da mídia (admin)'}
    >
      <p className="text-[9px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400/90">
        Admin · mídia
      </p>
      {loading && <p className="text-on-surface-variant/80">Lendo metadados…</p>}
      {failed && !loading && (
        <p className="text-on-surface-variant/80">Não foi possível ler tamanho/resolução (CORS?).</p>
      )}
      {info && !loading && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5">
          <dt className="text-on-surface-variant/70">nome</dt>
          <dd className="text-on-surface break-all">{info.name}</dd>
          <dt className="text-on-surface-variant/70">ext</dt>
          <dd className="text-on-surface">.{info.extension}</dd>
          <dt className="text-on-surface-variant/70">tamanho</dt>
          <dd className="text-on-surface">
            {info.sizeLabel}
            {info.sizeBytes != null ? ` (${info.sizeBytes.toLocaleString('pt-BR')} B)` : ''}
          </dd>
          <dt className="text-on-surface-variant/70">resolução</dt>
          <dd className="text-on-surface">{info.resolutionLabel}</dd>
          {kind === 'video' && info.durationSec != null && info.durationSec > 0 && (
            <>
              <dt className="text-on-surface-variant/70">duração</dt>
              <dd className="text-on-surface">{formatDuration(info.durationSec)}</dd>
            </>
          )}
          {info.mime && (
            <>
              <dt className="text-on-surface-variant/70">mime</dt>
              <dd className="text-on-surface">{info.mime}</dd>
            </>
          )}
        </dl>
      )}
    </div>
  )
}
