'use client'

import { useState, useTransition } from 'react'
import { Loader2, Pencil, Plus } from 'lucide-react'
import { ProntuarioErrorAlert } from './prontuario-ui'
import { RevisionHistoryButton } from './RevisionHistoryButton'
import {
  amendProntuarioEntry,
  type RevisionResourceType,
} from '@/lib/actions/prontuario-audit'

export type TimelineEntry = {
  id: string
  created_at: string
  content: string
  metaLabel?: string
  has_revisions?: boolean
}

export function EntryTimeline({
  entries,
  emptyMessage,
  composerPlaceholder,
  composerLabel,
  maxLength = 4000,
  text,
  onTextChange,
  isSaving,
  error,
  onAdd,
  headerExtra,
  amendResourceType,
  readOnly = false,
}: {
  entries: TimelineEntry[]
  emptyMessage: string
  composerPlaceholder: string
  composerLabel: string
  maxLength?: number
  text: string
  onTextChange: (v: string) => void
  isSaving: boolean
  error: string | null
  onAdd: () => void
  headerExtra?: React.ReactNode
  amendResourceType?: RevisionResourceType
  readOnly?: boolean
}) {
  const [amendingId, setAmendingId] = useState<string | null>(null)
  const [amendText, setAmendText] = useState('')
  const [amendReason, setAmendReason] = useState('')
  const [amendError, setAmendError] = useState<string | null>(null)
  const [isAmending, startAmend] = useTransition()

  function startAmendFlow(entry: TimelineEntry) {
    setAmendingId(entry.id)
    setAmendText(entry.content)
    setAmendReason('')
    setAmendError(null)
  }

  function submitAmend() {
    if (!amendingId || !amendResourceType) return
    setAmendError(null)
    startAmend(async () => {
      const res = await amendProntuarioEntry(
        amendResourceType,
        amendingId,
        amendText,
        amendReason || undefined,
      )
      if (res.error) {
        setAmendError(res.error)
        return
      }
      setAmendingId(null)
      window.location.reload()
    })
  }

  return (
    <div className="space-y-4">
      {entries.length > 0 ? (
        <ul className="space-y-2">
          {entries.map(entry => (
            <li
              key={entry.id}
              className="rounded-xl border border-outline-variant/20 bg-surface-container-high/40 px-3 py-2.5"
            >
              <div className="mb-1 flex items-center justify-between gap-2">
                <p className="text-[10px] font-medium text-outline">
                  {entry.metaLabel ?? new Date(entry.created_at).toLocaleDateString('pt-BR')}
                </p>
                <div className="flex items-center gap-2">
                  {entry.has_revisions && amendResourceType && (
                    <RevisionHistoryButton
                      resourceType={amendResourceType}
                      resourceId={entry.id}
                    />
                  )}
                  {amendResourceType && !readOnly && amendingId !== entry.id && (
                    <button
                      type="button"
                      onClick={() => startAmendFlow(entry)}
                      className="inline-flex cursor-pointer items-center gap-1 text-[10px] font-semibold text-on-surface-variant hover:text-primary"
                    >
                      <Pencil className="h-3 w-3" />
                      Retificar
                    </button>
                  )}
                </div>
              </div>
              {amendingId === entry.id ? (
                <div className="space-y-2">
                  <textarea
                    value={amendText}
                    onChange={e => setAmendText(e.target.value)}
                    rows={4}
                    maxLength={maxLength}
                    className="w-full resize-y rounded-xl border border-outline-variant/40 bg-surface px-3 py-2 text-sm"
                  />
                  <input
                    type="text"
                    value={amendReason}
                    onChange={e => setAmendReason(e.target.value)}
                    placeholder="Motivo da retificação (opcional)"
                    className="w-full rounded-xl border border-outline-variant/40 bg-surface px-3 py-2 text-sm"
                  />
                  {amendError && <ProntuarioErrorAlert message={amendError} />}
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={isAmending || !amendText.trim()}
                      onClick={submitAmend}
                      className="cursor-pointer rounded-xl bg-primary px-3 py-1.5 text-xs font-semibold text-on-primary disabled:opacity-50"
                    >
                      {isAmending ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : 'Salvar retificação'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setAmendingId(null)}
                      className="cursor-pointer rounded-xl border border-outline-variant/40 px-3 py-1.5 text-xs font-semibold text-on-surface-variant"
                    >
                      Cancelar
                    </button>
                  </div>
                </div>
              ) : (
                <p className="whitespace-pre-wrap text-sm leading-relaxed text-on-surface">
                  {entry.content}
                </p>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm italic text-on-surface-variant">{emptyMessage}</p>
      )}

      {error && <ProntuarioErrorAlert message={error} />}

      {!readOnly && (
        <div className="space-y-3 rounded-2xl border border-outline-variant/30 bg-surface-container-lowest/80 p-3">
          {headerExtra}
          <textarea
            value={text}
            onChange={e => onTextChange(e.target.value)}
            placeholder={composerPlaceholder}
            rows={4}
            maxLength={maxLength}
            disabled={isSaving}
            className="w-full resize-y min-h-[6rem] rounded-xl border border-outline-variant/40 bg-surface px-3 py-2.5 text-sm text-on-surface placeholder:text-on-surface-variant/60 focus:outline-none focus:ring-2 focus:ring-primary/40 disabled:opacity-50"
          />
          <div className="flex items-center justify-between gap-3">
            <span className="text-[10px] tabular-nums text-outline">
              {text.length}/{maxLength}
            </span>
            <button
              type="button"
              disabled={!text.trim() || isSaving}
              onClick={onAdd}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-on-primary transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {isSaving ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="h-3.5 w-3.5" />
              )}
              {composerLabel}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
