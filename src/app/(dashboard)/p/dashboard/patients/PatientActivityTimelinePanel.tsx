'use client'

import { History, MessageCircle, PenLine, UserRound } from 'lucide-react'
import type { PatientActivityTimelineEntry } from '@/lib/actions/patient-activity'

function formatOccurredAt(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function KindBadge({ kind }: { kind: PatientActivityTimelineEntry['kind'] }) {
  if (kind === 'whatsapp') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-primary/25 bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
        <MessageCircle className="h-3 w-3" />
        WhatsApp
      </span>
    )
  }
  if (kind === 'manual_notice') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-700 dark:border-amber-800 dark:bg-amber-900/20 dark:text-amber-400">
        <PenLine className="h-3 w-3" />
        Aviso
      </span>
    )
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-outline-variant/40 bg-surface-container px-2 py-0.5 text-[10px] font-semibold text-on-surface-variant">
      <UserRound className="h-3 w-3" />
      Evento
    </span>
  )
}

export function PatientActivityTimelinePanel({
  entries,
}: {
  entries: PatientActivityTimelineEntry[]
}) {
  const visibleEntries = entries.slice(0, 50)

  return (
    <div className="rounded-3xl border border-outline-variant/50 bg-surface-container-lowest shadow-ambient overflow-hidden">
      <div className="px-6 py-4 border-b border-outline-variant/30 flex items-center gap-2">
        <History className="w-4 h-4 text-primary" />
        <h3 className="text-sm font-bold text-on-surface uppercase tracking-wide">
          Histórico do paciente
        </h3>
      </div>

      <div className="px-6 py-4">
        {visibleEntries.length === 0 ? (
          <p className="text-sm text-on-surface-variant italic">
            Nenhum evento registrado ainda. Novos cadastros, edições, agendamentos e avisos
            aparecerão aqui.
          </p>
        ) : (
          <ul className="space-y-3">
            {visibleEntries.map((entry) => (
              <li
                key={entry.id}
                className="flex flex-wrap items-start gap-x-3 gap-y-1 rounded-2xl border border-outline-variant/25 bg-surface-container-low px-3 py-2.5"
              >
                <span className="text-xs text-outline shrink-0 min-w-[120px]">
                  {formatOccurredAt(entry.occurredAt)}
                </span>
                <KindBadge kind={entry.kind} />
                <span className="text-sm font-medium text-on-surface flex-1 min-w-[140px]">
                  {entry.label}
                </span>
                <span className="w-full text-xs text-on-surface-variant pl-0 sm:pl-[132px]">
                  por: {entry.actorLabel}
                  {entry.bookingSourceLabel ? ` · ${entry.bookingSourceLabel}` : ''}
                  {entry.status ? ` · ${entry.status}` : ''}
                  {entry.detail ? ` · ${entry.detail}` : ''}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
