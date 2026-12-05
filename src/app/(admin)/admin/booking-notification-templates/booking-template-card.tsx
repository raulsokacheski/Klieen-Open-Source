'use client'

import { memo, useRef, useState } from 'react'
import { AlertTriangle, Bookmark, CircleDot, Stethoscope, UserRound } from 'lucide-react'
import type { BookingTemplateRow } from '@/lib/actions/admin-booking-notifications'
import {
  BOOKING_TEMPLATE_INSERT_VAR_GROUPS,
  snippetForVar,
} from './booking-template-insert-vars'
import { insertSnippetAtCaret } from './booking-template-insert-snippet'
import { TemplateVariableQuickAddMenu } from './TemplateVariableQuickAddMenu'

const AUDIENCE_LABELS: Record<string, string> = {
  patient: 'Paciente',
  professional: 'Profissional',
  professional_on_patient_failure: 'Profissional · falha ao paciente',
}

const AUDIENCE_ICONS = {
  patient: UserRound,
  professional: Stethoscope,
  professional_on_patient_failure: AlertTriangle,
} as const

const AUDIENCE_ACCENTS: Record<string, string> = {
  patient:
    'border-l-emerald-500/80 bg-gradient-to-br from-emerald-500/[0.06] to-transparent dark:from-emerald-500/[0.08]',
  professional:
    'border-l-sky-500/70 bg-gradient-to-br from-sky-500/[0.06] to-transparent dark:from-sky-500/[0.08]',
  professional_on_patient_failure:
    'border-l-amber-500/80 bg-gradient-to-br from-amber-500/[0.07] to-transparent dark:from-amber-500/[0.08]',
}

function useCharCount(initialLen: number) {
  const [n, setN] = useState(initialLen)
  return [n, setN] as const
}

export const BookingTemplateCard = memo(function BookingTemplateCard({ row }: { row: BookingTemplateRow }) {
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const selectRef = useRef<HTMLSelectElement>(null)
  const savedSelectionRef = useRef<{ start: number; end: number } | null>(null)
  const [quickMenu, setQuickMenu] = useState<{ left: number; top: number } | null>(null)
  const [charCount, setCharCount] = useCharCount(row.body_template?.length ?? 0)

  const accent = AUDIENCE_ACCENTS[row.audience] ?? 'border-l-primary/50 bg-surface-container-lowest/80'
  const AudIcon = AUDIENCE_ICONS[row.audience as keyof typeof AUDIENCE_ICONS] ?? CircleDot

  function insertChosen() {
    const ta = textareaRef.current
    const sel = selectRef.current
    if (!ta || !sel?.value?.trim()) return

    insertSnippetAtCaret(ta, snippetForVar(sel.value.trim()))
    sel.value = ''
    setCharCount(ta.value.length)
  }

  function onTextareaContextMenu(e: React.MouseEvent<HTMLTextAreaElement>) {
    e.preventDefault()
    const ta = e.currentTarget
    savedSelectionRef.current = {
      start: ta.selectionStart,
      end: ta.selectionEnd,
    }
    try {
      ta.focus({ preventScroll: true })
    } catch {
      ta.focus()
    }
    setQuickMenu({ left: e.clientX, top: e.clientY })
  }

  return (
    <div
      className={[
        'overflow-hidden rounded-2xl border border-outline-variant/35 shadow-sm',
        'border-l-[3px]',
        accent,
      ].join(' ')}
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-outline-variant/25 bg-surface-container-low/40 px-4 py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface-container-highest/90 text-on-surface shadow-inner">
            <AudIcon className="h-4 w-4" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-bold text-on-surface">{AUDIENCE_LABELS[row.audience] ?? row.audience}</p>
            <p className="text-[11px] text-on-surface-variant">
              Bloco <code className="font-mono text-[10px] text-outline">{row.audience}</code>
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-3 p-4">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end sm:gap-3">
          <div className="min-w-0 flex-1 space-y-1.5">
            <label
              htmlFor={`var_pick_${row.id}`}
              className="flex items-center gap-1 text-[11px] font-semibold text-on-surface-variant"
            >
              <Bookmark className="h-3 w-3 opacity-70" aria-hidden />
              Inserir variável no cursor
            </label>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <select
                ref={selectRef}
                id={`var_pick_${row.id}`}
                defaultValue=""
                className={[
                  'w-full shrink-0 rounded-xl border px-3 py-2 text-sm bg-surface-container-highest text-on-surface',
                  'border-outline-variant/40 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30 sm:max-w-md',
                ].join(' ')}
              >
                <option value="">Escolher dado…</option>
                {BOOKING_TEMPLATE_INSERT_VAR_GROUPS.map((g) => (
                  <optgroup key={g.group} label={g.group}>
                    {g.items.map((i) => (
                      <option key={i.var} value={i.var}>
                        {i.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={insertChosen}
                title="Insere na posição do cursor"
                className="cursor-pointer shrink-0 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-on-primary shadow-sm hover:opacity-95 sm:min-w-[9rem]"
              >
                Inserir
              </button>
            </div>
          </div>
        </div>
        <div className="relative">
          <textarea
            ref={textareaRef}
            name={`body_${row.id}`}
            defaultValue={row.body_template}
            rows={11}
            onInput={(e) => setCharCount(e.currentTarget.value.length)}
            onContextMenu={onTextareaContextMenu}
            spellCheck
            required
            className={[
              'min-h-[220px] w-full resize-y rounded-xl border border-outline-variant/35 bg-surface-container-high',
              'px-3 py-3 font-mono text-sm leading-relaxed text-on-surface shadow-inner',
              'placeholder:text-outline focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25',
            ].join(' ')}
          />
          <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[10px] text-outline">
            <span>
              <kbd className="rounded border border-outline-variant/40 bg-surface-container-highest px-1 font-mono text-[9px]">
                Clique direito
              </kbd>{' '}
              no texto para buscar variáveis
            </span>
            <span className="tabular-nums text-on-surface-variant">{charCount} caracteres</span>
          </div>
          {quickMenu && (
            <TemplateVariableQuickAddMenu
              position={quickMenu}
              onClose={() => {
                savedSelectionRef.current = null
                setQuickMenu(null)
                const ta = textareaRef.current
                if (ta) {
                  try {
                    ta.focus({ preventScroll: true })
                  } catch {
                    ta.focus()
                  }
                }
              }}
              onPick={(varKey) => {
                const ta = textareaRef.current
                if (ta) {
                  try {
                    ta.focus({ preventScroll: true })
                  } catch {
                    ta.focus()
                  }
                  const saved = savedSelectionRef.current
                  if (saved) {
                    try {
                      ta.setSelectionRange(saved.start, saved.end)
                    } catch {
                      /* ignore */
                    }
                  }
                  savedSelectionRef.current = null
                  insertSnippetAtCaret(ta, snippetForVar(varKey))
                  setCharCount(ta.value.length)
                }
                setQuickMenu(null)
                const ta2 = textareaRef.current
                if (ta2) {
                  try {
                    ta2.focus({ preventScroll: true })
                  } catch {
                    ta2.focus()
                  }
                }
              }}
            />
          )}
        </div>
      </div>
    </div>
  )
})
