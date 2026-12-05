'use client'

import Link from 'next/link'
import { useMemo, useRef, useState, useTransition, type MouseEvent } from 'react'
import {
  AlertTriangle,
  BellRing,
  Bookmark,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  Edit3,
  Eye,
  Inbox,
  MessageSquareText,
  Save,
  Sparkles,
  Stethoscope,
  UserRound,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react'
import {
  type BusinessBookingTemplateRow,
  saveBusinessBookingNotificationTemplateByKeyAction,
  setBusinessTemplateOverrideAction,
} from '@/lib/actions/business-booking-notifications'
import { BOOKING_TEMPLATE_EVENT_EDITOR_HINTS, insertVarGroupsForEvent, snippetForVar } from '@/app/(admin)/admin/booking-notification-templates/booking-template-insert-vars'
import { insertSnippetAtCaret } from '@/app/(admin)/admin/booking-notification-templates/booking-template-insert-snippet'
import { TemplateVariableQuickAddMenu } from '@/app/(admin)/admin/booking-notification-templates/TemplateVariableQuickAddMenu'
import { BookingTemplateWhatsAppPreview } from '@/app/(admin)/admin/booking-notification-templates/BookingTemplateWhatsAppPreview'
import { DashboardToggleRow } from '@/components/dashboard/shared/DashboardToggleRow'
import { getBookingTemplateAudienceDescription } from '@/lib/notifications/booking-template-descriptions'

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
  booking_accepted: 'Agendamento confirmado',
  booking_cancelled: 'Cancelamento',
  booking_rescheduled: 'Reagendamento',
  booking_reminder_24h: 'Lembrete — 24h antes',
  booking_reminder_near: 'Lembrete — perto da consulta',
  booking_reminder: 'Lembrete manual',
  professional_agenda_preview: 'Agenda do dia seguinte',
  return_reminder_due: 'Retorno pós-consulta',
}

const EVENT_DESC: Partial<Record<string, string>> = {
  booking_submitted: 'Enviada quando o paciente solicita um horário.',
  booking_accepted: 'Enviada quando você confirma o agendamento.',
  booking_cancelled: 'Enviada quando o pedido é cancelado.',
  booking_rescheduled: 'Enviada quando a data ou horário muda.',
  booking_reminder_24h: 'Disparo automático cerca de 24 horas antes.',
  booking_reminder_near: 'Disparo automático minutos antes da consulta.',
  booking_reminder: 'Enviada manualmente pelo painel.',
  professional_agenda_preview: 'Resumo automático às 18h com os horários de amanhã.',
  return_reminder_due: 'Enviada quando o prazo de retorno é atingido.',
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
  professional_on_patient_failure: 'Profissional (falha ao paciente)',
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
  rows: BusinessBookingTemplateRow[]
  canUseCustomTemplates: boolean
}

export function BusinessWhatsAppTemplatesForm({ rows, canUseCustomTemplates }: Props) {
  const [activeEvent, setActiveEvent] = useState<string | null>(null)
  const [editingKey, setEditingKey] = useState<string | null>(null)
  const [viewingKey, setViewingKey] = useState<string | null>(null)
  const [drafts, setDrafts] = useState<Record<string, string>>(() =>
    Object.fromEntries(rows.map((row) => [row.key, row.body_template ?? ''])),
  )
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null)
  const [togglingEvent, setTogglingEvent] = useState<string | null>(null)
  const [isSaving, startSaving] = useTransition()
  const [isToggling, startToggling] = useTransition()

  const grouped = useMemo(() => {
    const map = new Map<string, BusinessBookingTemplateRow[]>()
    for (const row of rows) {
      if (!map.has(row.event)) map.set(row.event, [])
      map.get(row.event)!.push(row)
    }
    return EVENT_ORDER.map((event) => ({
      event,
      items: (map.get(event) ?? []).sort((a, b) => audienceSortKey(a.audience) - audienceSortKey(b.audience)),
    })).filter((group) => group.items.length > 0)
  }, [rows])

  const customCount = useMemo(
    () => grouped.filter(({ items }) => items.some((row) => row.enabled_override)).length,
    [grouped],
  )

  const rowByKey = useMemo(() => new Map(rows.map((row) => [row.key, row])), [rows])
  const editingRow = editingKey ? rowByKey.get(editingKey) ?? null : null
  const viewingRow = viewingKey ? rowByKey.get(viewingKey) ?? null : null

  function updateDraft(key: string, value: string) {
    setDrafts((prev) => ({ ...prev, [key]: value }))
  }

  function saveEditedRow(key: string, bodyTemplate: string) {
    startSaving(async () => {
      const result = await saveBusinessBookingNotificationTemplateByKeyAction({ key, bodyTemplate })
      if (result.error) {
        setFeedback({ type: 'error', message: result.error })
        return
      }
      setFeedback({ type: 'success', message: 'Texto salvo com sucesso.' })
      setEditingKey(null)
    })
  }

  function toggleEventOverride(event: string, enabled: boolean) {
    setTogglingEvent(event)
    startToggling(async () => {
      const result = await setBusinessTemplateOverrideAction({ event, enabled })
      setTogglingEvent(null)
      if (result.error) {
        setFeedback({ type: 'error', message: result.error })
        return
      }
      setFeedback({
        type: 'success',
        message: enabled ? 'Textos personalizados ativados para este tipo.' : 'Voltando ao padrão recomendado.',
      })
    })
  }

  function scrollToEvent(event: string) {
    setActiveEvent(event)
    document.getElementById(`evt-${event}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className="space-y-6 pb-8">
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

      <div className="relative overflow-hidden rounded-2xl border border-outline-variant/30 bg-surface-container-lowest shadow-sm">
        <div
          className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-br from-[#25D366]/12 via-primary/5 to-transparent"
          aria-hidden
        />
        <div className="relative space-y-4 p-4 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#25D366]/15 text-[#128C7E] dark:text-[#25D366]">
                <MessageSquareText className="h-5 w-5" aria-hidden />
              </span>
              <div>
                <p className="text-sm font-semibold text-on-surface">Como funciona</p>
                <p className="mt-0.5 max-w-2xl text-xs leading-relaxed text-on-surface-variant">
                  Sem o WhatsApp conectado, enviamos os textos padrão KLIEEN. Com o seu WhatsApp conectado,
                  usamos um texto padrão recomendado — e, se você ativar &quot;Usar meus textos&quot; por tipo de
                  mensagem, o seu texto personalizado passa a valer.
                </p>
              </div>
            </div>
            <span
              className={[
                'inline-flex w-fit items-center gap-1.5 self-start rounded-full px-3 py-1.5 text-xs font-semibold',
                canUseCustomTemplates
                  ? 'border border-[#25D366]/35 bg-[#25D366]/10 text-[#128C7E] dark:text-[#25D366]'
                  : 'border border-amber-300/50 bg-amber-50 text-amber-900 dark:border-amber-700/40 dark:bg-amber-900/20 dark:text-amber-100',
              ].join(' ')}
            >
              {canUseCustomTemplates ? (
                <>
                  <Wifi className="h-3.5 w-3.5" aria-hidden />
                  WhatsApp conectado
                </>
              ) : (
                <>
                  <WifiOff className="h-3.5 w-3.5" aria-hidden />
                  WhatsApp desconectado
                </>
              )}
            </span>
          </div>

          {!canUseCustomTemplates ? (
            <div className="flex flex-col gap-2 rounded-xl border border-amber-300/40 bg-amber-50/80 px-3 py-3 sm:flex-row sm:items-center sm:justify-between dark:border-amber-700/35 dark:bg-amber-900/15">
              <p className="text-xs leading-relaxed text-amber-950 dark:text-amber-100">
                Conecte seu WhatsApp em <strong>Integrações</strong> para usar textos personalizados. Enquanto
                desconectado, o sistema envia os textos padrão KLIEEN.
              </p>
              <Link
                href="/b/dashboard/integration"
                className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-amber-900/90 px-3 py-2 text-xs font-semibold text-white transition hover:bg-amber-900 dark:bg-amber-800 dark:hover:bg-amber-700"
              >
                Conectar WhatsApp
                <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          ) : null}

          <dl className="flex flex-wrap gap-2">
            <div className="flex items-center gap-2 rounded-xl border border-outline-variant/25 bg-surface-container-high/80 px-3 py-2">
              <MessageSquareText className="h-4 w-4 shrink-0 text-primary" aria-hidden />
              <div>
                <dd className="text-sm font-bold tabular-nums text-on-surface">{grouped.length}</dd>
                <dt className="text-[10px] font-medium uppercase tracking-wide text-outline">tipos de mensagem</dt>
              </div>
            </div>
            <div className="flex items-center gap-2 rounded-xl border border-outline-variant/25 bg-surface-container-high/80 px-3 py-2">
              <Sparkles className="h-4 w-4 shrink-0 text-primary" aria-hidden />
              <div>
                <dd className="text-sm font-bold tabular-nums text-on-surface">{customCount}</dd>
                <dt className="text-[10px] font-medium uppercase tracking-wide text-outline">personalizados</dt>
              </div>
            </div>
          </dl>
        </div>
      </div>

      {grouped.length === 0 ? (
        <div className="rounded-2xl border border-outline-variant/30 bg-surface-container-low px-4 py-8 text-center text-sm text-on-surface-variant">
          Nenhum template disponível no momento.
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,240px)_minmax(0,1fr)] lg:items-start">
          <nav
            aria-label="Tipos de mensagem"
            className="rounded-2xl border border-outline-variant/25 bg-surface-container-low/50 p-3 lg:sticky lg:top-4 lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto lg:border-0 lg:bg-transparent lg:p-0"
          >
            <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-outline">
              Navegar
            </p>
            <ul className="flex flex-col gap-2">
              {grouped.map(({ event, items }) => {
                const Icon = EVENT_ICONS[event as keyof typeof EVENT_ICONS] ?? Inbox
                const isCustom = items.some((row) => row.enabled_override)
                const isActive = activeEvent === event
                return (
                  <li key={event}>
                    <button
                      type="button"
                      onClick={() => scrollToEvent(event)}
                      className={[
                        'flex w-full cursor-pointer items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-medium transition',
                        isActive
                          ? 'border-primary/50 bg-primary/10 text-primary shadow-sm'
                          : 'border-outline-variant/30 bg-surface-container-lowest text-on-surface hover:border-primary/35 hover:bg-primary/5',
                      ].join(' ')}
                    >
                      <Icon className="h-4 w-4 shrink-0 opacity-80" aria-hidden />
                      <span className="min-w-0 flex-1 truncate">{EVENT_LABELS[event] ?? event}</span>
                      {isCustom ? (
                        <span className="shrink-0 rounded-full bg-primary/15 px-1.5 py-0.5 text-[9px] font-bold uppercase text-primary">
                          Meu
                        </span>
                      ) : null}
                    </button>
                  </li>
                )
              })}
            </ul>
          </nav>

          <div className="min-w-0 space-y-5">
            {grouped.map(({ event, items }) => {
              const EventIcon = EVENT_ICONS[event as keyof typeof EVENT_ICONS] ?? Inbox
              const eventOverrideEnabled = items.some((row) => row.enabled_override)
              const isEventToggling = isToggling && togglingEvent === event

              return (
                <section
                  key={event}
                  id={`evt-${event}`}
                  className="scroll-mt-24 overflow-hidden rounded-2xl border border-outline-variant/30 bg-surface-container-lowest shadow-sm"
                >
                  <div className="border-b border-outline-variant/20 bg-gradient-to-r from-primary/[0.06] to-transparent px-4 py-4 sm:px-5">
                    <div className="flex items-start gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/12 text-primary">
                        <EventIcon className="h-5 w-5" aria-hidden />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="text-sm font-bold text-on-surface sm:text-base">
                            {EVENT_LABELS[event] ?? event}
                          </h2>
                          <span
                            className={[
                              'inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide',
                              eventOverrideEnabled
                                ? 'bg-primary/15 text-primary'
                                : 'bg-surface-container-high text-outline',
                            ].join(' ')}
                          >
                            {eventOverrideEnabled
                              ? 'Personalizado'
                              : canUseCustomTemplates
                                ? 'Padrão recomendado'
                                : 'Padrão KLIEEN'}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs leading-relaxed text-on-surface-variant">
                          {EVENT_DESC[event] ?? 'Mensagens para este tipo de evento.'}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="border-b border-outline-variant/15 bg-surface-container-low/60 px-4 py-3 sm:px-5">
                    <DashboardToggleRow
                      title="Usar meus textos"
                      description={
                        eventOverrideEnabled
                          ? 'Suas mensagens editadas serão enviadas neste tipo.'
                          : canUseCustomTemplates
                            ? 'O sistema usa o texto padrão recomendado para este tipo.'
                            : 'O sistema usa os textos padrão KLIEEN para este tipo.'
                      }
                      enabled={eventOverrideEnabled}
                      onChange={() => toggleEventOverride(event, !eventOverrideEnabled)}
                      isPending={isEventToggling}
                      switchLabel={`${eventOverrideEnabled ? 'Desativar' : 'Ativar'} textos personalizados de ${EVENT_LABELS[event] ?? event}`}
                      disabled={!canUseCustomTemplates}
                      className="rounded-xl border border-outline-variant/25 bg-surface-container-lowest px-3 py-3"
                    />
                  </div>

                  <ul className="divide-y divide-outline-variant/15">
                    {items.map((row) => {
                      const AudIcon = AUDIENCE_ICONS[row.audience as keyof typeof AUDIENCE_ICONS] ?? UserRound
                      const disabledByPlan = !row.is_editable_by_plan
                      const disabledByConnection = !canUseCustomTemplates
                      const editDisabled = disabledByPlan || disabledByConnection
                      const audienceDescription = getBookingTemplateAudienceDescription(row.event, row.audience)

                      return (
                        <li key={row.key} className="px-4 py-4 sm:px-5">
                          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                            <div className="min-w-0 flex-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="inline-flex items-center gap-1.5 rounded-lg bg-surface-container-high px-2 py-1 text-xs font-semibold text-on-surface">
                                  <AudIcon className="h-3.5 w-3.5 text-primary" aria-hidden />
                                  {AUDIENCE_LABELS[row.audience] ?? row.audience}
                                </span>
                              </div>
                              <p className="mt-2 text-sm leading-relaxed text-on-surface-variant">
                                {audienceDescription}
                              </p>
                            </div>

                            <div className="flex shrink-0 gap-2">
                              <button
                                type="button"
                                onClick={() => setViewingKey(row.key)}
                                className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-outline-variant/35 bg-surface-container px-3 py-2 text-xs font-semibold text-on-surface transition hover:border-primary/40 hover:bg-primary/5 hover:text-primary"
                                aria-label={`Prévia da mensagem para ${AUDIENCE_LABELS[row.audience] ?? row.audience}`}
                              >
                                <Eye className="h-4 w-4" />
                                Prévia
                              </button>
                              <button
                                type="button"
                                disabled={editDisabled}
                                onClick={() => setEditingKey(row.key)}
                                className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-xs font-semibold text-on-primary transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-50"
                                aria-label={`Editar texto para ${AUDIENCE_LABELS[row.audience] ?? row.audience}`}
                                title={
                                  disabledByPlan
                                    ? 'Seu plano não permite editar este texto.'
                                    : disabledByConnection
                                      ? 'Conecte seu WhatsApp para personalizar.'
                                      : undefined
                                }
                              >
                                <Edit3 className="h-4 w-4" />
                                Editar
                              </button>
                            </div>
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                </section>
              )
            })}
          </div>
        </div>
      )}

      {editingRow ? (
        <EditTemplateModal
          row={editingRow}
          initialValue={drafts[editingRow.key] ?? ''}
          isSaving={isSaving}
          onSave={(nextValue) => {
            updateDraft(editingRow.key, nextValue)
            saveEditedRow(editingRow.key, nextValue)
          }}
          onClose={() => setEditingKey(null)}
        />
      ) : null}

      {viewingRow ? (
        <ViewTemplateModal
          row={viewingRow}
          template={drafts[viewingRow.key] ?? ''}
          overrideEnabled={viewingRow.enabled_override}
          canUseCustomTemplates={canUseCustomTemplates}
          onClose={() => setViewingKey(null)}
        />
      ) : null}
    </div>
  )
}

function ViewTemplateModal({
  row,
  template,
  overrideEnabled,
  canUseCustomTemplates,
  onClose,
}: {
  row: BusinessBookingTemplateRow
  template: string
  overrideEnabled: boolean
  canUseCustomTemplates: boolean
  onClose: () => void
}) {
  const usesGlobalAtSend = !canUseCustomTemplates || !overrideEnabled

  return (
    <div
      className="fixed inset-0 z-[90] flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="business-template-view-title"
    >
      <div className="relative flex max-h-[92vh] w-full max-w-3xl flex-col rounded-t-3xl border border-outline-variant/35 bg-surface-container-lowest shadow-2xl sm:rounded-3xl">
        <div className="flex items-start justify-between gap-3 border-b border-outline-variant/20 px-5 py-4">
          <div className="min-w-0">
            <h2 id="business-template-view-title" className="text-base font-bold text-on-surface">
              Prévia da mensagem
            </h2>
            <p className="mt-1 text-xs text-on-surface-variant">
              {EVENT_LABELS[row.event] ?? row.event} · {AUDIENCE_LABELS[row.audience] ?? row.audience}
            </p>
            {usesGlobalAtSend ? (
              <p className="mt-2 text-xs text-on-surface-variant">
                No envio atual será usado o{' '}
                <strong className="font-semibold text-on-surface">
                  {canUseCustomTemplates ? 'texto padrão recomendado' : 'texto padrão KLIEEN'}
                </strong>
                {overrideEnabled && !canUseCustomTemplates
                  ? ' — conecte seu WhatsApp para usar seus textos.'
                  : !overrideEnabled
                    ? ' — ative "Usar meus textos" neste tipo para personalizar.'
                    : '.'}
              </p>
            ) : (
              <p className="mt-2 text-xs text-on-surface-variant">
                Assim a mensagem será enviada com seus textos personalizados.
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-xl p-2 text-on-surface-variant transition hover:bg-surface-container-high"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="overflow-y-auto px-5 py-4">
          <BookingTemplateWhatsAppPreview template={template} />
        </div>

        <div className="border-t border-outline-variant/20 px-5 py-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-outline-variant/35 bg-surface-container px-4 py-2 text-sm font-semibold text-on-surface hover:bg-surface-container-high"
            >
              Fechar
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

function EditTemplateModal({
  row,
  initialValue,
  isSaving,
  onSave,
  onClose,
}: {
  row: BusinessBookingTemplateRow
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

  function insertVariable(variable: string) {
    const textarea = textareaRef.current
    if (!textarea) return
    insertSnippetAtCaret(textarea, snippetForVar(variable))
    setLocalValue(textarea.value)
  }

  function onTextareaContextMenu(e: MouseEvent<HTMLTextAreaElement>) {
    e.preventDefault()
    const textarea = e.currentTarget
    savedSelectionRef.current = {
      start: textarea.selectionStart,
      end: textarea.selectionEnd,
    }
    setQuickMenu({ left: e.clientX, top: e.clientY })
  }

  function applyFormatting(wrapper: { left: string; right: string }) {
    const textarea = textareaRef.current
    if (!textarea) return
    const start = textarea.selectionStart
    const end = textarea.selectionEnd
    const selected = textarea.value.slice(start, end)
    textarea.setRangeText(`${wrapper.left}${selected}${wrapper.right}`, start, end, 'end')
    setLocalValue(textarea.value)
  }

  return (
    <div
      className="fixed inset-0 z-[90] flex items-end justify-center bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="business-template-modal-title"
    >
      <div className="relative flex max-h-[92vh] w-full max-w-3xl flex-col rounded-t-3xl border border-outline-variant/35 bg-surface-container-lowest shadow-2xl sm:rounded-3xl">
        <div className="flex items-start justify-between gap-3 border-b border-outline-variant/20 px-5 py-4">
          <div className="min-w-0">
            <h2 id="business-template-modal-title" className="text-base font-bold text-on-surface">
              Editar mensagem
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
            <label htmlFor={`var_pick_${row.key}`} className="flex items-center gap-1 text-xs font-semibold text-on-surface">
              <Bookmark className="h-3.5 w-3.5" />
              Inserir variável
            </label>
            <div className="mt-2 flex flex-col gap-2 sm:flex-row">
              <select
                id={`var_pick_${row.key}`}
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
                onClick={() => {
                  const variable = selectRef.current?.value?.trim()
                  if (!variable) return
                  insertVariable(variable)
                  if (selectRef.current) selectRef.current.value = ''
                }}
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
                  para formatação e variáveis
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
                { id: 'fmt-bold', label: 'Negrito (*texto*)', onClick: () => { applyFormatting({ left: '*', right: '*' }); setQuickMenu(null) } },
                { id: 'fmt-italic', label: 'Itálico (_texto_)', onClick: () => { applyFormatting({ left: '_', right: '_' }); setQuickMenu(null) } },
                { id: 'fmt-strike', label: 'Riscado (~texto~)', onClick: () => { applyFormatting({ left: '~', right: '~' }); setQuickMenu(null) } },
                { id: 'fmt-code', label: 'Monoespaçado (```texto```)', onClick: () => { applyFormatting({ left: '```', right: '```' }); setQuickMenu(null) } },
              ]}
              onClose={() => {
                savedSelectionRef.current = null
                setQuickMenu(null)
              }}
              onPick={(varKey) => {
                const textarea = textareaRef.current
                if (!textarea) return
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
              {isSaving ? 'Salvando…' : 'Salvar'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
