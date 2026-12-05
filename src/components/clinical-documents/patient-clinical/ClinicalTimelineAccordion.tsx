'use client'

import { useState } from 'react'
import {
  ChevronRight,
  ClipboardList,
  FileText,
  Loader2,
  Pill,
  Receipt,
  ScrollText,
  ShieldCheck,
} from 'lucide-react'
import type { ClinicalDocumentType } from '@/lib/clinical-documents/types/specialty-context'
import type { ClinicalTimelineEntry, ClinicalTimelineGroup } from '@/lib/actions/clinical-timeline'

const DOC_LABELS = {
  prescription: 'Receita',
  declaration: 'Declaração',
  receipt: 'Recibo',
} satisfies Record<ClinicalDocumentType, string>

const ENTRY_ICON_CLASS = 'h-3.5 w-3.5'

export function renderEntryIcon(entry: ClinicalTimelineEntry) {
  if (entry.parentId) return <FileText className={ENTRY_ICON_CLASS} aria-hidden />
  if (entry.kind === 'ficha') return <ClipboardList className={ENTRY_ICON_CLASS} aria-hidden />
  if (entry.documentType === 'prescription') return <Pill className={ENTRY_ICON_CLASS} aria-hidden />
  if (entry.documentType === 'declaration') {
    if (entry.label.toLowerCase().includes('termo')) {
      return <ShieldCheck className={ENTRY_ICON_CLASS} aria-hidden />
    }
    return <ScrollText className={ENTRY_ICON_CLASS} aria-hidden />
  }
  if (entry.documentType === 'receipt') return <Receipt className={ENTRY_ICON_CLASS} aria-hidden />
  return <FileText className={ENTRY_ICON_CLASS} aria-hidden />
}

export function entryKindLabel(entry: ClinicalTimelineEntry): string {
  if (entry.parentId) return 'Adendo'
  if (entry.kind === 'ficha') return 'Ficha'
  if (entry.documentType === 'prescription') {
    return entry.sourceFichaId ? 'Receita · ficha' : 'Receita avulsa'
  }
  if (entry.documentType === 'declaration' && entry.label.toLowerCase().includes('termo')) {
    return 'Termo'
  }
  if (entry.documentType) return DOC_LABELS[entry.documentType]
  return 'Documento'
}

export function entryTitle(entry: ClinicalTimelineEntry): string {
  if (entry.kind === 'ficha') {
    return entry.schemaName?.trim() || entry.label
  }
  if (entry.documentType === 'prescription' && !entry.parentId) {
    return entry.sourceFichaId ? 'Receita (ficha)' : 'Receita avulsa'
  }
  return entry.label || entryKindLabel(entry)
}

export function isDraft(entry: ClinicalTimelineEntry): boolean {
  if (entry.parentId) return false
  return !entry.finalizedAt
}

export function formatEntryWhen(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function formatGroupWhen(group: ClinicalTimelineGroup): string {
  if (group.booking?.preferredDate) {
    const [y, m, day] = group.booking.preferredDate.split('-')
    const time = group.booking.preferredTime?.slice(0, 5)
    return time ? `${day}/${m}/${y} · ${time}` : `${day}/${m}/${y}`
  }
  return group.label.replace(/^Atendimento\s*[·•]\s*/i, '').trim() || group.label
}

function countEntries(items: ClinicalTimelineEntry[]): number {
  return items.reduce((total, item) => total + 1 + countEntries(item.addenda), 0)
}

type ClinicalTimelineAccordionProps = {
  groups: ClinicalTimelineGroup[]
  loadingItemId: string | null
  onOpen: (entry: ClinicalTimelineEntry) => void
}

/**
 * Documentos clínicos agrupados por consulta, um accordion por atendimento
 * (a consulta mais recente vem aberta; as demais ficam fechadas por padrão).
 */
export function PatientClinicalTimelineCards({
  groups,
  loadingItemId,
  onOpen,
}: ClinicalTimelineAccordionProps) {
  const [expandedKey, setExpandedKey] = useState<string | null>(
    groups[0] ? (groups[0].bookingId ?? 'standalone') : null,
  )

  return (
    <div className="mt-1 flex flex-col gap-2">
      {groups.map((group) => {
        const key = group.bookingId ?? 'standalone'
        const ended = Boolean(group.booking?.sessionEndedAt)
        const standalone = !group.bookingId
        const when = formatGroupWhen(group)
        const expanded = expandedKey === key
        const docCount = countEntries(group.items)

        return (
          <section
            key={key}
            className="overflow-hidden rounded-md border border-outline-variant/40 bg-surface-container-lowest"
          >
            <button
              type="button"
              onClick={() => setExpandedKey(expanded ? null : key)}
              aria-expanded={expanded}
              className="flex w-full cursor-pointer items-center gap-3 px-3 py-2.5 text-left transition-colors hover:bg-surface-container-high/40"
            >
              <ChevronRight
                className={`h-3.5 w-3.5 shrink-0 text-outline transition-transform ${expanded ? 'rotate-90' : ''}`}
                aria-hidden
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-semibold text-on-surface">
                  {standalone ? 'Avulsos' : when}
                  {!standalone && group.booking?.serviceName ? (
                    <span className="font-normal text-on-surface-variant">
                      {' '}
                      · {group.booking.serviceName}
                    </span>
                  ) : null}
                </p>
                {group.booking?.professionalName ? (
                  <p className="truncate text-[11px] text-outline">
                    {group.booking.professionalName}
                    {ended ? ' · Encerrado' : ' · Em andamento'}
                  </p>
                ) : standalone ? (
                  <p className="text-[11px] text-outline">Fora de atendimento</p>
                ) : null}
              </div>
              <span className="shrink-0 rounded bg-surface-container-high px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-on-surface-variant">
                {docCount} doc{docCount === 1 ? '' : 's'}
              </span>
            </button>

            {expanded ? (
              <ul className="border-t border-outline-variant/30 bg-surface-container-low px-3 py-1">
                {group.items.map((item) => (
                  <TimelineEntryRow
                    key={`${item.kind}-${item.id}`}
                    entry={item}
                    loadingItemId={loadingItemId}
                    onOpen={onOpen}
                  />
                ))}
              </ul>
            ) : null}
          </section>
        )
      })}
    </div>
  )
}

export function TimelineEntryRow({
  entry,
  loadingItemId,
  onOpen,
  depth = 0,
}: {
  entry: ClinicalTimelineEntry
  loadingItemId: string | null
  onOpen: (entry: ClinicalTimelineEntry) => void
  depth?: number
}) {
  const title = entryTitle(entry)
  const kindLabel = entryKindLabel(entry)
  const draft = isDraft(entry)
  const loading = loadingItemId === entry.id

  return (
    <>
      <li>
        <button
          type="button"
          onClick={() => void onOpen(entry)}
          disabled={loading}
          className={`group flex w-full cursor-pointer items-center gap-2.5 border-b border-outline-variant/20 py-2 text-left transition-colors last:border-b-0 hover:bg-surface-container-high/50 disabled:opacity-60 ${
            depth > 0 ? 'pl-7' : 'pl-0.5'
          } pr-1`}
        >
          <span className="flex h-7 w-7 shrink-0 items-center justify-center text-on-surface-variant">
            {loading ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : renderEntryIcon(entry)}
          </span>

          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-2">
              <p className="truncate text-sm font-medium text-on-surface">{title}</p>
              {draft ? (
                <span className="shrink-0 rounded bg-surface-container-high px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-on-surface-variant">
                  Rascunho
                </span>
              ) : null}
            </div>
            <p className="truncate text-[11px] text-outline">
              {kindLabel}
              <span className="text-outline/50"> · </span>
              {formatEntryWhen(entry.updatedAt)}
            </p>
          </div>

          <span className="shrink-0 text-xs font-semibold text-primary opacity-100 sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100">
            Ver
          </span>
        </button>
      </li>
      {entry.addenda.map((child) => (
        <TimelineEntryRow
          key={`${child.kind}-${child.id}`}
          entry={child}
          loadingItemId={loadingItemId}
          onOpen={onOpen}
          depth={depth + 1}
        />
      ))}
    </>
  )
}
