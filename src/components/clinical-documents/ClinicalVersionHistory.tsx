'use client'

import { useState } from 'react'
import { ChevronDown, ChevronRight, History, Loader2 } from 'lucide-react'
import { getClinicalDocument } from '@/lib/actions/clinical-documents'
import { getClinicalFichaRecord } from '@/lib/actions/clinical-ficha'
import { ClinicalRenderedHtmlViewer } from '@/components/clinical-documents/ClinicalRenderedHtmlViewer'
import type { ClinicalVersionEntry } from '@/lib/clinical-documents/clinical-version-chain'

type ClinicalVersionHistoryProps = {
  versions: ClinicalVersionEntry[]
  /** Versão exibida no editor principal (destaque na lista). */
  activeVersionId: string | null
  source: 'document' | 'ficha'
}

function formatWhen(iso: string) {
  try {
    return new Date(iso).toLocaleString('pt-BR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  } catch {
    return iso
  }
}

/** Histórico de original + adendos abaixo do documento principal. */
export function ClinicalVersionHistory({
  versions,
  activeVersionId,
  source,
}: ClinicalVersionHistoryProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [previewHtml, setPreviewHtml] = useState<string | null>(null)
  const [loadingId, setLoadingId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  if (versions.length <= 1) return null

  async function togglePreview(entry: ClinicalVersionEntry) {
    if (expandedId === entry.id) {
      setExpandedId(null)
      setPreviewHtml(null)
      setError(null)
      return
    }
    setExpandedId(entry.id)
    setPreviewHtml(null)
    setError(null)
    setLoadingId(entry.id)
    try {
      if (source === 'ficha') {
        const result = await getClinicalFichaRecord(entry.id)
        if ('error' in result) {
          setError(result.error ?? 'Não foi possível carregar esta versão.')
          return
        }
        setPreviewHtml(result.record?.renderedHtml || '<p>Sem pré-visualização disponível.</p>')
      } else {
        const result = await getClinicalDocument(entry.id)
        if ('error' in result) {
          setError(result.error ?? 'Não foi possível carregar esta versão.')
          return
        }
        setPreviewHtml(
          result.document.renderedHtml || '<p>Sem pré-visualização disponível.</p>',
        )
      }
    } finally {
      setLoadingId(null)
    }
  }

  return (
    <section className="rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-4 sm:p-5">
      <div className="mb-3 flex items-center gap-2">
        <History className="h-4 w-4 text-primary" aria-hidden />
        <div>
          <p className="text-sm font-semibold text-on-surface">Histórico de edições</p>
          <p className="text-xs text-on-surface-variant">
            A versão principal acima é a mais recente. Toque para ver edições anteriores.
          </p>
        </div>
      </div>

      <ul className="divide-y divide-outline-variant/25">
        {[...versions].reverse().map((entry) => {
          const isLatest = entry.id === versions[versions.length - 1]?.id
          const isActive = entry.id === activeVersionId
          const isExpanded = expandedId === entry.id
          const label = entry.parentId
            ? entry.addendumReason
              ? `Adendo — ${entry.addendumReason}`
              : 'Adendo'
            : 'Original'
          return (
            <li key={entry.id}>
              <button
                type="button"
                onClick={() => void togglePreview(entry)}
                className={`flex w-full cursor-pointer items-start gap-3 px-1 py-3 text-left transition-colors hover:bg-primary/[0.04] ${
                  isActive ? 'bg-primary/[0.06]' : ''
                }`}
              >
                <span className="mt-0.5 text-on-surface-variant">
                  {loadingId === entry.id ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                  ) : isExpanded ? (
                    <ChevronDown className="h-4 w-4" aria-hidden />
                  ) : (
                    <ChevronRight className="h-4 w-4" aria-hidden />
                  )}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-on-surface">{label}</p>
                    {isLatest ? (
                      <span className="rounded-md bg-secondary-container/50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-secondary">
                        Atual
                      </span>
                    ) : null}
                    {isActive ? (
                      <span className="rounded-md bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary">
                        Em exibição
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-0.5 text-xs text-on-surface-variant">
                    {formatWhen(entry.updatedAt)}
                  </p>
                </div>
              </button>
              {isExpanded ? (
                <div className="pb-3 pl-8">
                  {error && expandedId === entry.id ? (
                    <p className="text-sm text-error" role="alert">
                      {error}
                    </p>
                  ) : null}
                  {previewHtml && expandedId === entry.id ? (
                    <ClinicalRenderedHtmlViewer html={previewHtml} />
                  ) : null}
                </div>
              ) : null}
            </li>
          )
        })}
      </ul>
    </section>
  )
}
