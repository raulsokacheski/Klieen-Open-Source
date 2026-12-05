'use client'

import { useState, useTransition } from 'react'
import { History, Loader2, X } from 'lucide-react'
import {
  getEntryRevisions,
  type EntryRevision,
  type RevisionResourceType,
} from '@/lib/actions/prontuario-audit'

function formatDate(iso: string) {
  return new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function RevisionHistoryButton({
  resourceType,
  resourceId,
}: {
  resourceType: RevisionResourceType
  resourceId: string
}) {
  const [open, setOpen] = useState(false)
  const [rows, setRows] = useState<EntryRevision[]>([])
  const [loading, setLoading] = useState(false)

  async function handleOpen() {
    setOpen(true)
    setLoading(true)
    const data = await getEntryRevisions(resourceType, resourceId)
    setRows(data)
    setLoading(false)
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => void handleOpen()}
        className="inline-flex cursor-pointer items-center gap-1 text-[10px] font-semibold text-primary hover:underline"
      >
        <History className="h-3 w-3" />
        Histórico
      </button>
    )
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-4 backdrop-blur-sm">
      <div className="max-h-[80vh] w-full max-w-lg overflow-hidden rounded-2xl border border-outline-variant/40 bg-surface shadow-xl">
        <div className="flex items-center justify-between border-b border-outline-variant/30 px-4 py-3">
          <h4 className="text-sm font-bold text-on-surface">Histórico de retificações</h4>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="cursor-pointer text-on-surface-variant hover:text-on-surface"
            aria-label="Fechar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="max-h-[60vh] overflow-y-auto px-4 py-3 space-y-3">
          {loading ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-primary" />
            </div>
          ) : rows.length === 0 ? (
            <p className="text-sm italic text-on-surface-variant">Nenhuma retificação registrada.</p>
          ) : (
            rows.map(row => (
              <div
                key={row.id}
                className="rounded-xl border border-outline-variant/25 bg-surface-container-low/60 px-3 py-2.5 text-sm"
              >
                <p className="text-[10px] font-medium text-outline mb-1">
                  Versão {row.revision_number} — {formatDate(row.amended_at)}
                </p>
                {row.reason && (
                  <p className="text-xs text-on-surface-variant mb-1">
                    Motivo: {row.reason}
                  </p>
                )}
                {row.previous_content && (
                  <div className="mb-2">
                    <p className="text-[10px] font-semibold text-outline uppercase">Anterior</p>
                    <p className="whitespace-pre-wrap text-xs text-on-surface-variant line-through decoration-error/40">
                      {row.previous_content.length > 500
                        ? `${row.previous_content.slice(0, 500)}…`
                        : row.previous_content}
                    </p>
                  </div>
                )}
                {row.new_content && (
                  <div>
                    <p className="text-[10px] font-semibold text-outline uppercase">Substituído por</p>
                    <p className="whitespace-pre-wrap text-xs text-on-surface">
                      {row.new_content.length > 500
                        ? `${row.new_content.slice(0, 500)}…`
                        : row.new_content}
                    </p>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
