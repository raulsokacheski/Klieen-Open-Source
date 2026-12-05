'use client'

import { useActionState, useMemo } from 'react'
import {
  BellRing,
  CalendarClock,
  CheckCircle2,
  CircleDot,
  Inbox,
  Loader2,
  Save,
  XCircle,
} from 'lucide-react'
import type { BookingTemplateRow } from '@/lib/actions/admin-booking-notifications'
import { saveBookingNotificationTemplatesAction } from '@/lib/actions/admin-booking-notifications'
import { BookingTemplateCard } from './booking-template-card'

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
  booking_cancelled: XCircle,
  booking_rescheduled: CalendarClock,
  booking_reminder_24h: BellRing,
  booking_reminder_near: BellRing,
  booking_reminder: BellRing,
  professional_agenda_preview: CalendarClock,
  return_reminder_due: CalendarClock,
} as const

function audienceSortKey(a: string): number {
  if (a === 'patient') return 0
  if (a === 'professional') return 1
  if (a === 'professional_on_patient_failure') return 2
  return 9
}

interface Props {
  rows: BookingTemplateRow[]
}

export function BookingTemplatesForm({ rows }: Props) {
  const [state, action, pending] = useActionState(saveBookingNotificationTemplatesAction, undefined)

  const grouped = useMemo(() => {
    const map = new Map<string, BookingTemplateRow[]>()
    for (const r of rows) {
      if (!map.has(r.event)) map.set(r.event, [])
      map.get(r.event)!.push(r)
    }
    return EVENT_ORDER.map((ev) => ({
      event: ev,
      items: (map.get(ev) ?? []).sort((a, b) => audienceSortKey(a.audience) - audienceSortKey(b.audience)),
    })).filter((g) => g.items.length > 0)
  }, [rows])

  return (
    <form action={action} className="space-y-8 pb-6">
      {state?.error && (
        <div
          role="alert"
          className="rounded-2xl border border-error/35 bg-error/10 px-4 py-3 text-sm text-error"
        >
          {state.error}
        </div>
      )}
      {state?.success && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-2xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-900 dark:border-green-800 dark:bg-green-900/25 dark:text-green-200"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          Alterações salvas com sucesso.
        </div>
      )}

      <div className="rounded-2xl border border-outline-variant/30 bg-gradient-to-br from-surface-container-high/50 to-surface-container-lowest/80 p-4 shadow-sm sm:p-5">
        <p className="text-sm font-semibold text-on-surface">Como editar</p>
        <ul className="mt-2 list-inside list-disc space-y-1 text-xs leading-relaxed text-on-surface-variant marker:text-primary">
          <li>
            Use variáveis como{' '}
            <code className="rounded bg-surface-container-high px-1 font-mono text-[11px]">{'{{patient_name}}'}</code> — o
            painel insere no cursor.
          </li>
          <li>
            No modelo &quot;falha ao paciente&quot;, inclua{' '}
            <code className="rounded bg-surface-container-high px-1 font-mono text-[11px]">{'{{delivery_error}}'}</code>{' '}
            para o motivo retornado pela API.
          </li>
        </ul>
      </div>

      {grouped.length > 1 && (
        <nav
          aria-label="Ir para evento"
          className="sticky top-2 z-20 -mx-1 flex flex-wrap gap-2 rounded-2xl border border-outline-variant/25 bg-surface-container-lowest/95 px-3 py-3 shadow-sm backdrop-blur-md sm:px-4"
        >
          <span className="flex w-full items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-outline sm:mr-1 sm:w-auto">
            <CircleDot className="h-3 w-3" />
            Eventos
          </span>
          {grouped.map(({ event }) => {
            const Icon = EVENT_ICONS[event as keyof typeof EVENT_ICONS] ?? Inbox
            return (
              <a
                key={event}
                href={`#evt-${event}`}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-outline-variant/35 bg-surface-container-high px-3 py-1.5 text-xs font-medium text-on-surface transition hover:border-primary/40 hover:bg-primary/5 hover:text-primary"
              >
                <Icon className="h-3.5 w-3.5 opacity-80" aria-hidden />
                {EVENT_LABELS[event] ?? event}
              </a>
            )
          })}
        </nav>
      )}

      <div className="space-y-10">
        {grouped.map(({ event, items }) => {
          const EvIcon = EVENT_ICONS[event as keyof typeof EVENT_ICONS] ?? Inbox
          return (
            <section
              key={event}
              id={`evt-${event}`}
              className="scroll-mt-28 rounded-3xl border border-outline-variant/30 bg-surface-container-lowest/90 shadow-[0_8px_30px_-12px_rgba(0,0,0,0.12)] dark:shadow-[0_8px_30px_-12px_rgba(0,0,0,0.45)]"
            >
              <div className="flex flex-col gap-1 border-b border-outline-variant/25 bg-gradient-to-r from-primary/[0.07] via-transparent to-transparent px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <span className="mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary/12 text-primary">
                    <EvIcon className="h-5 w-5" aria-hidden />
                  </span>
                  <div>
                    <h2 className="text-base font-bold tracking-tight text-on-surface">{EVENT_LABELS[event] ?? event}</h2>
                    <p className="mt-0.5 max-w-xl text-xs text-on-surface-variant">
                      {EVENT_DESC[event] ?? 'Mensagens para este tipo de evento.'}
                    </p>
                    <p className="mt-1 font-mono text-[10px] text-outline">{event}</p>
                  </div>
                </div>
                <span className="inline-flex w-fit items-center rounded-full bg-surface-container-high px-2.5 py-1 text-[10px] font-medium text-outline">
                  {items.length} mensagem(ns)
                </span>
              </div>
              <div className="flex flex-col gap-5 p-4 sm:p-5">
                {items.map((row) => (
                  <BookingTemplateCard key={row.id} row={row} />
                ))}
              </div>
            </section>
          )
        })}
      </div>

      <div className="sticky bottom-0 z-20 mt-14 flex justify-end rounded-t-2xl border border-outline-variant/30 bg-surface-container-lowest/95 px-1 py-4 shadow-[0_-12px_32px_-8px_rgba(0,0,0,0.08)] backdrop-blur-sm dark:shadow-[0_-12px_32px_-8px_rgba(0,0,0,0.35)]">
        <button
          type="submit"
          disabled={pending}
          className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-primary px-7 py-3 text-sm font-bold text-on-primary shadow-lg shadow-primary/20 transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-45"
        >
          {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Salvar todos os templates
        </button>
      </div>
    </form>
  )
}
