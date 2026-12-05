'use client'

import { useEffect, useMemo, useRef, useState, useTransition, type MouseEvent } from 'react'
import {
  AlertTriangle,
  BellRing,
  Bookmark,
  CalendarClock,
  CheckCircle2,
  Circle,
  Edit3,
  Inbox,
  Save,
  Stethoscope,
  UserRound,
  X,
} from 'lucide-react'
import type { AdminTemplateScope, BookingTemplateRow } from '@/lib/actions/admin-booking-notifications'
import { saveBookingNotificationTemplateByIdAction } from '@/lib/actions/admin-booking-notifications'
import { BOOKING_TEMPLATE_EVENT_EDITOR_HINTS, insertVarGroupsForEvent, snippetForVar } from './booking-template-insert-vars'
import { insertSnippetAtCaret } from './booking-template-insert-snippet'
import { TemplateVariableQuickAddMenu } from './TemplateVariableQuickAddMenu'
import { BookingTemplateWhatsAppPreview } from './BookingTemplateWhatsAppPreview'

const EVENT_ORDER = [
  'booking_submitted',
  'booking_accepted',
  'booking_cancelled',
  'booking_rescheduled',
  'booking_reminder_24h',
  'booking_reminder_near',
  'booking_reminder',
  'professional_agenda_preview',
  'return_reminder_due',
] as const

const EVENT_LABELS: Record<string, string> = {
  booking_submitted: 'Pedido enviado',
  booking_accepted: 'Aceito / confirmado',
  booking_cancelled: 'Cancelado',
  booking_rescheduled: 'Reagendado',
  booking_reminder_24h: 'Lembrete automático — 24h antes',
  booking_reminder_near: 'Lembrete automático — antes da consulta',
  booking_reminder: 'Lembrete manual',
  professional_agenda_preview: 'Aviso de agenda — dia seguinte',
  return_reminder_due: 'Retorno pós-consulta — prazo atingido',
}

const EVENT_DESC: Partial<Record<string, string>> = {
  booking_submitted: 'Notificações quando um cliente envia um novo pedido.',
  booking_accepted: 'Quando o agendamento é confirmado no painel.',
  booking_cancelled: 'Quando o pedido é cancelado.',
  booking_rescheduled: 'Quando a data ou horário é alterada.',
  booking_reminder_24h: 'Disparo automático ~24 horas antes da consulta (WhatsApp).',
  booking_reminder_near: 'Disparo automático minutos antes da consulta (WhatsApp).',
  booking_reminder: 'Disparo manual de lembrete pelo painel (WhatsApp).',
  professional_agenda_preview: 'Resumo automático às 18h com quantidade e horários do dia seguinte (WhatsApp ao profissional).',
  return_reminder_due: 'Disparo automático quando o prazo de retorno pós-consulta é atingido (WhatsApp ao paciente).',
}

const EVENT_ICONS = {
  booking_submitted: Inbox,
  booking_accepted: CheckCircle2,
  booking_cancelled: X,
  booking_rescheduled: CalendarClock,
  booking_reminder_24h: BellRing,
  booking_reminder_near: BellRing,
  booking_reminder: BellRing,
  professional_agenda_preview: CalendarClock,
  return_reminder_due: CalendarClock,
} as const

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

function audienceSortKey(a: string): number {
  if (a === 'patient') return 0
  if (a === 'professional') return 1
  if (a === 'professional_on_patient_failure') return 2
  return 9
}

interface Props {
  rows: BookingTemplateRow[]
  scope?: AdminTemplateScope
}

export function BookingTemplatesListForm({ rows, scope = 'klieen_official' }: Props) {
  const [editingId, setEditingId] = useState<string | null>(null)
  const [drafts, setDrafts] = useState<Record<string, string>>(() =>
    Object.fromEntries(rows.map((row) => [row.id, row.body_template ?? ''])),
  )
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null)
  const [isSaving, startSaving] = useTransition()
  const rowById = useMemo(() => new Map(rows.map((row) => [row.id, row])), [rows])

  const grouped = useMemo(() => {
    const map = new Map<string, BookingTemplateRow[]>()
    for (const row of rows) {
      if (!map.has(row.event)) map.set(row.event, [])
      map.get(row.event)!.push(row)
    }
    return EVENT_ORDER.map((event) => ({
      event,
      items: (map.get(event) ?? []).sort((a, b) => audienceSortKey(a.audience) - audienceSortKey(b.audience)),
    })).filter((group) => group.items.length > 0)
  }, [rows])

  const editingRow = editingId ? rowById.get(editingId) ?? null : null

  function updateDraft(rowId: string, value: string) {
    setDrafts((prev) => ({ ...prev, [rowId]: value }))
  }

  function previewText(template: string): string {
    const firstLine = template.split('\n').map((part) => part.trim()).find(Boolean) ?? ''
    if (firstLine.length <= 120) return firstLine || 'Texto vazio'
    return `${firstLine.slice(0, 117)}...`
  }

  function saveEditedRow(rowId: string, bodyTemplate: string) {
    startSaving(async () => {
      const result = await saveBookingNotificationTemplateByIdAction({ id: rowId, bodyTemplate, scope })
      if (result.error) {
        setFeedback({ type: 'error', message: result.error })
        return
      }
      setFeedback({ type: 'success', message: 'Texto salvo com sucesso.' })
      setEditingId(null)
    })
  }

  return (
    <div className="space-y-8 pb-6">
      {feedback?.type === 'error' ? (
        <div role="alert" className="rounded-2xl border border-error/35 bg-error/10 px-4 py-3 text-sm text-error">
          {feedback.message}
        </div>
      ) : null}

      {feedback?.type === 'success' ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-2xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-900 dark:border-green-800 dark:bg-green-900/25 dark:text-green-200"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          {feedback.message}
        </div>
      ) : null}

      <div className="rounded-2xl border border-outline-variant/30 bg-gradient-to-br from-surface-container-high/50 to-surface-container-lowest/80 p-4 shadow-sm sm:p-5">
        <p className="text-sm font-semibold text-on-surface">Lista por grupos e módulos</p>
        <p className="mt-1 text-xs leading-relaxed text-on-surface-variant">
          Clique no ícone de editar para abrir o popup. O texto é salvo no botão &quot;Salvar todos os templates&quot;.
        </p>
      </div>

      <nav
        aria-label="Ir para grupo de evento"
        className="sticky top-2 z-20 -mx-1 flex flex-wrap gap-2 rounded-2xl border border-outline-variant/25 bg-surface-container-lowest/95 px-3 py-3 shadow-sm backdrop-blur-md sm:px-4"
      >
        <span className="flex w-full items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-outline sm:mr-1 sm:w-auto">
          <Circle className="h-3 w-3" />
          Grupos
        </span>
        {grouped.map(({ event, items }) => {
          const Icon = EVENT_ICONS[event as keyof typeof EVENT_ICONS] ?? Inbox
          return (
            <a
              key={event}
              href={`#evt-${event}`}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-outline-variant/35 bg-surface-container-high px-3 py-1.5 text-xs font-medium text-on-surface transition hover:border-primary/40 hover:bg-primary/5 hover:text-primary"
            >
              <Icon className="h-3.5 w-3.5 opacity-80" aria-hidden />
              {EVENT_LABELS[event] ?? event}
              <span className="rounded-full bg-surface-container-low px-1.5 py-0.5 text-[10px]">{items.length}</span>
            </a>
          )
        })}
      </nav>

      <div className="space-y-8">
        {grouped.map(({ event, items }) => {
          const EventIcon = EVENT_ICONS[event as keyof typeof EVENT_ICONS] ?? Inbox
          return (
            <section
              key={event}
              id={`evt-${event}`}
              className="scroll-mt-28 rounded-3xl border border-outline-variant/30 bg-surface-container-lowest/90 shadow-[0_8px_30px_-12px_rgba(0,0,0,0.12)] dark:shadow-[0_8px_30px_-12px_rgba(0,0,0,0.45)]"
            >
              <div className="flex flex-col gap-1 border-b border-outline-variant/25 bg-gradient-to-r from-primary/[0.07] via-transparent to-transparent px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary/12 text-primary">
                    <EventIcon className="h-5 w-5" aria-hidden />
                  </span>
                  <div>
                    <h2 className="text-base font-bold tracking-tight text-on-surface">{EVENT_LABELS[event] ?? event}</h2>
                    <p className="mt-0.5 max-w-xl text-xs text-on-surface-variant">
                      {EVENT_DESC[event] ?? 'Mensagens para este tipo de evento.'}
                    </p>
                  </div>
                </div>
                <span className="inline-flex w-fit items-center rounded-full bg-surface-container-high px-2.5 py-1 text-[10px] font-medium text-outline">
                  {items.length} módulo(s)
                </span>
              </div>

              <ul className="space-y-3 p-4 sm:p-5">
                {items.map((row) => {
                  const AudIcon = AUDIENCE_ICONS[row.audience as keyof typeof AUDIENCE_ICONS] ?? Circle
                  const currentBody = drafts[row.id] ?? ''
                  return (
                    <li
                      key={row.id}
                      className="flex items-start justify-between gap-3 rounded-2xl border border-outline-variant/30 bg-surface-container-lowest px-4 py-3"
                    >
                      <div className="min-w-0">
                        <p className="flex items-center gap-2 text-sm font-semibold text-on-surface">
                          <AudIcon className="h-4 w-4 shrink-0 text-primary/90" />
                          {AUDIENCE_LABELS[row.audience] ?? row.audience}
                        </p>
                        <p className="mt-1 text-xs text-on-surface-variant">{previewText(currentBody)}</p>
                        <p className="mt-1 font-mono text-[10px] text-outline">
                          módulo: {row.audience} · {(currentBody || '').length} chars
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => setEditingId(row.id)}
                        className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-outline-variant/35 bg-surface-container px-3 py-2 text-xs font-semibold text-on-surface transition hover:border-primary/40 hover:text-primary"
                        aria-label={`Editar texto de ${AUDIENCE_LABELS[row.audience] ?? row.audience}`}
                      >
                        <Edit3 className="h-4 w-4" />
                        Editar
                      </button>

                    </li>
                  )
                })}
              </ul>
            </section>
          )
        })}
      </div>

      {editingRow ? (
        <BookingTemplateEditModal
          row={editingRow}
          initialValue={drafts[editingRow.id] ?? ''}
          isSaving={isSaving}
          onSave={(nextValue) => {
            updateDraft(editingRow.id, nextValue)
            saveEditedRow(editingRow.id, nextValue)
          }}
          onClose={() => setEditingId(null)}
        />
      ) : null}
    </div>
  )
}

function BookingTemplateEditModal({
  row,
  initialValue,
  isSaving,
  onSave,
  onClose,
}: {
  row: BookingTemplateRow
  initialValue: string
  isSaving: boolean
  onSave: (value: string) => void
  onClose: () => void
}) {
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  const selectRef = useRef<HTMLSelectElement>(null)
  const savedSelectionRef = useRef<{ start: number; end: number } | null>(null)
  const [quickMenu, setQuickMenu] = useState<{ left: number; top: number } | null>(null)
  const [localValue, setLocalValue] = useState(initialValue)
  const insertVarGroups = useMemo(() => insertVarGroupsForEvent(row.event), [row.event])
  const editorHint = BOOKING_TEMPLATE_EVENT_EDITOR_HINTS[row.event]

  useEffect(() => {
    setLocalValue(initialValue)
  }, [initialValue, row.id])

  function insertVariable(variable: string) {
    const textarea = textareaRef.current
    if (!textarea) return
    insertSnippetAtCaret(textarea, snippetForVar(variable))
    setLocalValue(textarea.value)
  }

  function insertChosen() {
    const variable = selectRef.current?.value?.trim()
    if (!variable) return
    insertVariable(variable)
    if (selectRef.current) {
      selectRef.current.value = ''
    }
  }

  function onTextareaContextMenu(e: MouseEvent<HTMLTextAreaElement>) {
    e.preventDefault()
    const textarea = e.currentTarget
    savedSelectionRef.current = {
      start: textarea.selectionStart,
      end: textarea.selectionEnd,
    }
    try {
      textarea.focus({ preventScroll: true })
    } catch {
      textarea.focus()
    }
    setQuickMenu({ left: e.clientX, top: e.clientY })
  }

  function applyFormatting(wrapper: { left: string; right: string }) {
    const textarea = textareaRef.current
    if (!textarea) return
    const start = textarea.selectionStart
    const end = textarea.selectionEnd
    const selected = textarea.value.slice(start, end)
    const nextText = `${wrapper.left}${selected}${wrapper.right}`
    textarea.setRangeText(nextText, start, end, 'end')
    if (start === end) {
      const caret = start + wrapper.left.length
      try {
        textarea.setSelectionRange(caret, caret)
      } catch {
        /* ignore */
      }
    }
    setLocalValue(textarea.value)
  }

  return (
    <div
      className="fixed inset-0 z-[90] flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="booking-template-modal-title"
    >
      <div className="relative flex max-h-[92vh] w-full max-w-3xl flex-col rounded-t-3xl border border-outline-variant/35 bg-surface-container-lowest shadow-2xl sm:rounded-3xl">
        <div className="flex items-start justify-between gap-3 border-b border-outline-variant/20 px-5 py-4">
          <div className="min-w-0">
            <h2 id="booking-template-modal-title" className="text-base font-bold text-on-surface">
              Editar texto
            </h2>
            <p className="mt-1 text-xs text-on-surface-variant">
              {EVENT_LABELS[row.event] ?? row.event} · {AUDIENCE_LABELS[row.audience] ?? row.audience}
            </p>
          </div>
          <button
            type="button"
            disabled={isSaving}
            onClick={onClose}
            className="cursor-pointer rounded-xl p-2 text-on-surface-variant transition hover:bg-surface-container-high disabled:cursor-not-allowed disabled:opacity-50"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 overflow-y-auto px-5 py-4">
          {editorHint ? (
            <p className="rounded-xl border border-primary/20 bg-primary/5 px-3 py-2 text-xs leading-relaxed text-on-surface-variant">
              {editorHint}
            </p>
          ) : null}
          <div className="rounded-2xl border border-outline-variant/30 bg-surface-container-low p-3">
            <label
              htmlFor={`var_pick_${row.id}`}
              className="flex items-center gap-1 text-xs font-semibold text-on-surface"
            >
              <Bookmark className="h-3.5 w-3.5" />
              Variáveis por grupos/módulos
            </label>
            <div className="mt-2 flex flex-col gap-2 sm:flex-row">
              <select
                id={`var_pick_${row.id}`}
                ref={selectRef}
                defaultValue=""
                className="w-full rounded-xl border border-outline-variant/40 bg-surface-container-highest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
              >
                <option value="">Escolher variável…</option>
                {insertVarGroups.map((group) => (
                  <optgroup key={group.group} label={group.group}>
                    {group.items.map((item) => (
                      <option key={item.var} value={item.var}>
                        {item.label}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
              <button
                type="button"
                onClick={insertChosen}
                className="cursor-pointer rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-on-primary hover:opacity-95"
              >
                Inserir
              </button>
            </div>
          </div>

          <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
            <div>
              <textarea
                ref={textareaRef}
                value={localValue}
                onChange={(e) => setLocalValue(e.currentTarget.value)}
                onContextMenu={onTextareaContextMenu}
                rows={14}
                required
                className="min-h-[300px] w-full resize-y rounded-xl border border-outline-variant/35 bg-surface-container-high px-3 py-3 font-mono text-sm leading-relaxed text-on-surface shadow-inner placeholder:text-outline focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25"
              />
              <div className="mt-1 flex flex-wrap items-center justify-between gap-2 text-[11px] text-outline">
                <span>
                  <kbd className="rounded border border-outline-variant/40 bg-surface-container-highest px-1 font-mono text-[10px]">
                    Clique direito
                  </kbd>{' '}
                  para abrir atalhos de variáveis
                </span>
                <span>{localValue.length} caracteres</span>
              </div>
            </div>
            <BookingTemplateWhatsAppPreview template={localValue} />
          </div>

          {quickMenu ? (
            <TemplateVariableQuickAddMenu
              position={quickMenu}
              actions={[
                {
                  id: 'fmt-bold',
                  label: 'Negrito (*texto*)',
                  onClick: () => {
                    applyFormatting({ left: '*', right: '*' })
                    setQuickMenu(null)
                  },
                },
                {
                  id: 'fmt-italic',
                  label: 'Itálico (_texto_)',
                  onClick: () => {
                    applyFormatting({ left: '_', right: '_' })
                    setQuickMenu(null)
                  },
                },
                {
                  id: 'fmt-strike',
                  label: 'Riscado (~texto~)',
                  onClick: () => {
                    applyFormatting({ left: '~', right: '~' })
                    setQuickMenu(null)
                  },
                },
                {
                  id: 'fmt-code',
                  label: 'Monoespaçado (```texto```)',
                  onClick: () => {
                    applyFormatting({ left: '```', right: '```' })
                    setQuickMenu(null)
                  },
                },
              ]}
              onClose={() => {
                savedSelectionRef.current = null
                setQuickMenu(null)
              }}
              onPick={(varKey) => {
                const textarea = textareaRef.current
                if (!textarea) {
                  setQuickMenu(null)
                  return
                }
                try {
                  textarea.focus({ preventScroll: true })
                } catch {
                  textarea.focus()
                }
                const saved = savedSelectionRef.current
                if (saved) {
                  try {
                    textarea.setSelectionRange(saved.start, saved.end)
                  } catch {
                    /* ignore */
                  }
                }
                savedSelectionRef.current = null
                insertSnippetAtCaret(textarea, snippetForVar(varKey))
                setLocalValue(textarea.value)
                setQuickMenu(null)
              }}
            />
          ) : null}
        </div>

        <div className="border-t border-outline-variant/20 px-5 py-4">
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              disabled={isSaving}
              onClick={onClose}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-outline-variant/35 bg-surface-container px-4 py-2 text-sm font-semibold text-on-surface hover:bg-surface-container-high disabled:cursor-not-allowed disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={isSaving}
              onClick={() => onSave(localValue)}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-on-primary hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {isSaving ? 'Salvando...' : 'Salvar'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
