'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { Archive, ChevronLeft, ChevronRight, Loader2 } from 'lucide-react'
import {
  getExternalClinicalArchive,
  listExternalClinicalArchives,
  type ExternalClinicalArchiveDetail,
  type ExternalClinicalArchiveSummary,
} from '@/lib/actions/external-clinical-archives'

type Props = {
  businessId: string
  businessPatientId: string
}

function formatDateBr(iso: string) {
  const [y, m, d] = iso.split('-')
  if (!y || !m || !d) return iso
  return `${d}/${m}/${y}`
}

function formatTime(t: string | null) {
  if (!t) return ''
  return t.slice(0, 5)
}

function sourceLabel(source: string) {
  if (source === 'iclic') return 'iClic'
  return source
}

function ArchiveViewer({
  item,
  index,
  total,
  onPrev,
  onNext,
}: {
  item: ExternalClinicalArchiveDetail
  index: number
  total: number
  onPrev: () => void
  onNext: () => void
}) {
  const tabs = item.payload?.tabs ?? {}
  const tabNames = Object.keys(tabs)
  const attachments = item.payload?.attachments ?? []
  const [expandAll, setExpandAll] = useState(false)
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null)

  const lightboxAtt = lightboxIndex != null ? attachments[lightboxIndex] : null
  const canLightboxPrev = lightboxIndex != null && lightboxIndex > 0
  const canLightboxNext =
    lightboxIndex != null && lightboxIndex < attachments.length - 1

  useEffect(() => {
    setLightboxIndex(null)
  }, [item.id])

  useEffect(() => {
    if (lightboxIndex == null) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxIndex(null)
      if (e.key === 'ArrowLeft') {
        setLightboxIndex((i) => (i != null && i > 0 ? i - 1 : i))
      }
      if (e.key === 'ArrowRight') {
        setLightboxIndex((i) =>
          i != null && i < attachments.length - 1 ? i + 1 : i,
        )
      }
    }
    window.addEventListener('keydown', onKey)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
    }
  }, [lightboxIndex, attachments.length])

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-on-surface">
            {formatDateBr(item.recordDate)}
            {item.startTime ? (
              <span className="ml-2 font-normal text-on-surface-variant">
                {formatTime(item.startTime)}
                {item.endTime ? ` – ${formatTime(item.endTime)}` : ''}
              </span>
            ) : null}
          </p>
          <p className="text-xs text-on-surface-variant">
            {sourceLabel(item.source)}
            {item.physicianName ? ` · ${item.physicianName}` : ''}
            {item.procedureLabel ? ` · ${item.procedureLabel}` : ''}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs text-on-surface-variant">
            {index + 1} de {total}
          </span>
          <button
            type="button"
            onClick={() => setExpandAll((v) => !v)}
            className="cursor-pointer rounded-lg border border-outline-variant/50 px-2 py-1 text-xs font-medium text-on-surface"
          >
            {expandAll ? 'Recolher tudo' : 'Expandir tudo'}
          </button>
        </div>
      </div>

      {total > 1 ? (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onPrev}
            disabled={index <= 0}
            className="cursor-pointer rounded-lg border border-outline-variant/50 p-1.5 text-on-surface disabled:opacity-40"
            aria-label="Anterior"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <div className="min-w-0 flex-1" />
          <button
            type="button"
            onClick={onNext}
            disabled={index >= total - 1}
            className="cursor-pointer rounded-lg border border-outline-variant/50 p-1.5 text-on-surface disabled:opacity-40"
            aria-label="Próximo"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      ) : null}

      {tabNames.length === 0 ? (
        <p className="text-sm italic text-on-surface-variant">Sem blocos clínicos neste registro.</p>
      ) : (
        <div className="space-y-2">
          {tabNames.map((tab) => (
            <details
              key={`${item.id}-${tab}-${expandAll ? 'open' : 'closed'}`}
              open={expandAll}
              className="rounded-xl border border-outline-variant/40 bg-surface px-3 py-2"
            >
              <summary className="cursor-pointer text-sm font-semibold text-on-surface">{tab}</summary>
              <dl className="mt-2 space-y-2 border-t border-outline-variant/30 pt-2">
                {(tabs[tab] ?? []).map((field, i) => (
                  <div key={`${tab}-${i}-${field.name}`}>
                    <dt className="text-[11px] font-bold uppercase tracking-wide text-outline">
                      {field.name || 'Campo'}
                    </dt>
                    <dd className="whitespace-pre-wrap text-sm text-on-surface">
                      {field.value || '—'}
                    </dd>
                  </div>
                ))}
              </dl>
            </details>
          ))}
        </div>
      )}

      {attachments.length > 0 ? (
        <div className="space-y-2 rounded-xl border border-outline-variant/40 bg-surface px-3 py-3">
          <p className="text-sm font-semibold text-on-surface">
            Anexos deste atendimento ({attachments.length})
          </p>
          <div className="flex flex-wrap gap-2">
            {attachments.map((att, i) => (
              <button
                key={`${att.storagePath}-${i}`}
                type="button"
                disabled={!att.signedUrl}
                onClick={() => att.signedUrl && setLightboxIndex(i)}
                className="cursor-pointer group relative h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-outline-variant/40 bg-surface-container-low disabled:cursor-default disabled:opacity-50"
                title={att.fileName || `Anexo ${i + 1}`}
                aria-label={`Ampliar ${att.fileName || `anexo ${i + 1}`}`}
              >
                {att.signedUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={att.signedUrl}
                    alt=""
                    className="h-full w-full object-cover transition group-hover:opacity-90"
                    loading="lazy"
                  />
                ) : (
                  <span className="flex h-full items-center justify-center p-1 text-[9px] text-on-surface-variant">
                    —
                  </span>
                )}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-on-surface-variant">Toque na miniatura para ampliar</p>
        </div>
      ) : null}

      {lightboxAtt?.signedUrl && lightboxIndex != null ? (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/75 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Visualizar anexo"
          onClick={() => setLightboxIndex(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxIndex(null)}
            className="cursor-pointer absolute right-4 top-4 rounded-full bg-white/15 px-3 py-1.5 text-sm font-medium text-white hover:bg-white/25"
          >
            Fechar
          </button>
          {canLightboxPrev ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                setLightboxIndex((i) => (i != null ? i - 1 : i))
              }}
              className="cursor-pointer absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-white/15 p-2 text-white hover:bg-white/25"
              aria-label="Anexo anterior"
            >
              <ChevronLeft className="h-6 w-6" />
            </button>
          ) : null}
          {canLightboxNext ? (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation()
                setLightboxIndex((i) => (i != null ? i + 1 : i))
              }}
              className="cursor-pointer absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-white/15 p-2 text-white hover:bg-white/25"
              aria-label="Próximo anexo"
            >
              <ChevronRight className="h-6 w-6" />
            </button>
          ) : null}
          <div
            className="flex max-h-[90vh] max-w-[min(960px,100%)] flex-col items-center gap-2"
            onClick={(e) => e.stopPropagation()}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={lightboxAtt.signedUrl}
              alt={lightboxAtt.fileName || `Anexo ${lightboxIndex + 1}`}
              className="max-h-[82vh] w-auto max-w-full rounded-lg object-contain shadow-lg"
            />
            <p className="text-center text-xs text-white/80">
              {lightboxAtt.fileName || `Anexo ${lightboxIndex + 1}`}
              {attachments.length > 1
                ? ` · ${lightboxIndex + 1} de ${attachments.length}`
                : ''}
            </p>
          </div>
        </div>
      ) : null}
    </div>
  )
}

export function ExternalClinicalArchivePanel({ businessId, businessPatientId }: Props) {
  const [items, setItems] = useState<ExternalClinicalArchiveSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [activeIndex, setActiveIndex] = useState(0)
  const [detail, setDetail] = useState<ExternalClinicalArchiveDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [sectionOpen, setSectionOpen] = useState(false)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    void listExternalClinicalArchives(businessPatientId).then((res) => {
      if (cancelled) return
      if ('error' in res) {
        setError(res.error)
        setItems([])
      } else {
        setItems(res.items)
        setActiveIndex(0)
      }
      setLoading(false)
    })
    return () => {
      cancelled = true
    }
  }, [businessId, businessPatientId])

  const activeId = items[activeIndex]?.id ?? null

  const loadDetail = useCallback(
    async (id: string) => {
      setDetailLoading(true)
      const res = await getExternalClinicalArchive(id)
      if ('error' in res) {
        setError(res.error)
        setDetail(null)
      } else {
        setDetail(res.item)
      }
      setDetailLoading(false)
    },
    [],
  )

  useEffect(() => {
    if (!sectionOpen || !activeId) {
      return
    }
    void loadDetail(activeId)
  }, [sectionOpen, activeId, loadDetail])

  const chipItems = useMemo(() => items.slice(0, 80), [items])

  if (loading) {
    return (
      <div
        className="min-h-[5.5rem] rounded-2xl border border-outline-variant/25 bg-surface-container/20 p-4"
        aria-busy="true"
        aria-label="Carregando histórico de backup"
      >
        <div className="h-3 w-32 animate-pulse rounded bg-surface-container-high/60" />
        <div className="mt-3 h-4 w-48 animate-pulse rounded bg-surface-container-high/50" />
      </div>
    )
  }

  if (!items.length) return null

  return (
    <details
      className="rounded-2xl border border-amber-500/25 bg-amber-500/5 p-4"
      open={sectionOpen}
      onToggle={(e) => setSectionOpen((e.currentTarget as HTMLDetailsElement).open)}
    >
      <summary className="flex cursor-pointer list-none items-start gap-2 [&::-webkit-details-marker]:hidden">
        <Archive className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-bold uppercase tracking-widest text-amber-800/80">
            Histórico de backup
          </p>
          <p className="text-sm font-semibold text-on-surface">
            Sistema anterior ({sourceLabel(items[0]?.source ?? 'iclic')}) — só consulta
          </p>
          <p className="text-xs text-on-surface-variant">
            {items.length} atendimento{items.length === 1 ? '' : 's'} · toque para{' '}
            {sectionOpen ? 'recolher' : 'expandir'}
          </p>
        </div>
      </summary>

      <div className="mt-3 border-t border-amber-500/20 pt-3">
        {error ? <p className="mb-2 text-sm text-error">{error}</p> : null}

        {items.length > 1 ? (
          <div className="mb-3 flex gap-1.5 overflow-x-auto pb-1">
            {chipItems.map((it, i) => (
              <button
                key={it.id}
                type="button"
                onClick={() => setActiveIndex(i)}
                className={`cursor-pointer shrink-0 rounded-full border px-2.5 py-1 text-xs font-medium ${
                  i === activeIndex
                    ? 'border-amber-600 bg-amber-600 text-white'
                    : 'border-outline-variant/50 bg-surface text-on-surface'
                }`}
              >
                {formatDateBr(it.recordDate)}
                {it.startTime ? ` ${formatTime(it.startTime)}` : ''}
              </button>
            ))}
          </div>
        ) : null}

        {detailLoading || !detail ? (
          <div className="flex items-center gap-2 py-4 text-sm text-on-surface-variant">
            <Loader2 className="h-4 w-4 animate-spin" />
            Abrindo prontuário…
          </div>
        ) : (
          <ArchiveViewer
            item={detail}
            index={activeIndex}
            total={items.length}
            onPrev={() => setActiveIndex((i) => Math.max(0, i - 1))}
            onNext={() => setActiveIndex((i) => Math.min(items.length - 1, i + 1))}
          />
        )}
      </div>
    </details>
  )
}
