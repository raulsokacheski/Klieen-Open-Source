'use client'

import { useState, useTransition } from 'react'
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Inbox,
  MessageSquare,
  X,
  CheckCircle,
} from 'lucide-react'
import {
  TRANSACTIONAL_PATIENT_FAILURE_ALERT_DESCRIPTION,
  TRANSACTIONAL_PATIENT_FAILURE_ALERT_LABEL,
  TRANSACTIONAL_WHATSAPP_EVENTS,
  TRANSACTIONAL_WHATSAPP_EVENT_DESCRIPTIONS,
  TRANSACTIONAL_WHATSAPP_EVENT_LABELS,
  type TransactionalWhatsAppEvent,
  type TransactionalWhatsAppSettings,
} from '@/lib/notifications/transactional-notification-utils'
import {
  setTransactionalPatientFailureAlertEnabled,
  setTransactionalWhatsAppEventEnabled,
} from '@/lib/actions/whatsapp-notifications'

const EVENT_ICONS: Record<TransactionalWhatsAppEvent, typeof Inbox> = {
  booking_submitted: Inbox,
  booking_accepted: CheckCircle,
  booking_cancelled: X,
  booking_rescheduled: CalendarClock,
}

function ToggleSwitch({
  enabled,
  onChange,
  isPending,
  label,
}: {
  enabled: boolean
  onChange: () => void
  isPending: boolean
  label: string
}) {
  return (
    <button
      type="button"
      onClick={onChange}
      disabled={isPending}
      aria-checked={enabled}
      role="switch"
      aria-label={label}
      className={[
        'relative inline-flex h-7 w-14 shrink-0 items-center rounded-full transition-colors touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50',
        isPending ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
        enabled ? 'bg-primary' : 'bg-surface-container-highest',
      ].join(' ')}
    >
      <span
        className={[
          'inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform duration-200',
          enabled ? 'translate-x-8' : 'translate-x-1',
        ].join(' ')}
      />
    </button>
  )
}

export function TransactionalWhatsAppNotificationsCard({
  initial,
}: {
  initial: TransactionalWhatsAppSettings
}) {
  const [settings, setSettings] = useState(initial)
  const [pendingEvent, setPendingEvent] = useState<TransactionalWhatsAppEvent | 'failure_alert' | null>(null)
  const [savedEvent, setSavedEvent] = useState<TransactionalWhatsAppEvent | 'failure_alert' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [, startTransition] = useTransition()

  function toggle(event: TransactionalWhatsAppEvent) {
    const next = !settings[event]
    setSettings((prev) => ({ ...prev, [event]: next }))
    setPendingEvent(event)
    setSavedEvent(null)
    setError(null)

    startTransition(async () => {
      const res = await setTransactionalWhatsAppEventEnabled(event, next)
      setPendingEvent(null)
      if ('error' in res && res.error) {
        setSettings((prev) => ({ ...prev, [event]: !next }))
        setError(res.error)
        return
      }
      setSavedEvent(event)
      setTimeout(() => setSavedEvent(null), 2000)
    })
  }

  function toggleFailureAlert() {
    const next = !settings.patient_failure_alert_enabled
    setSettings((prev) => ({ ...prev, patient_failure_alert_enabled: next }))
    setPendingEvent('failure_alert')
    setSavedEvent(null)
    setError(null)

    startTransition(async () => {
      const res = await setTransactionalPatientFailureAlertEnabled(next)
      setPendingEvent(null)
      if ('error' in res && res.error) {
        setSettings((prev) => ({ ...prev, patient_failure_alert_enabled: !next }))
        setError(res.error)
        return
      }
      setSavedEvent('failure_alert')
      setTimeout(() => setSavedEvent(null), 2000)
    })
  }

  return (
    <section className="rounded-2xl border border-outline-variant/35 bg-surface-container-lowest p-4 shadow-sm sm:p-5">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <MessageSquare className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-on-surface">Mensagens transacionais</p>
          <p className="mt-1 text-xs leading-relaxed text-on-surface-variant">
            Controle geral do negócio: pedido enviado, confirmação, cancelamento e reagendamento.
            Desligar um tipo interrompe o WhatsApp ao <strong className="font-semibold text-on-surface">paciente e ao profissional</strong> naquele evento.
            Toggles por profissional (abaixo) refinam quem recebe dentro do que estiver ativo aqui.
          </p>
        </div>
      </div>

      {error ? <p className="mt-4 text-xs text-error">{error}</p> : null}

      <ul className="mt-5 divide-y divide-outline-variant/20 rounded-xl border border-outline-variant/25">
        {TRANSACTIONAL_WHATSAPP_EVENTS.map((event) => {
          const Icon = EVENT_ICONS[event]
          const enabled = settings[event]
          return (
            <li
              key={event}
              className="flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="min-w-0 flex items-start gap-3">
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-surface-container-high text-primary">
                  <Icon className="h-4 w-4" aria-hidden />
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-on-surface">
                    {TRANSACTIONAL_WHATSAPP_EVENT_LABELS[event]}
                  </p>
                  <p className="mt-0.5 text-xs text-on-surface-variant">
                    {TRANSACTIONAL_WHATSAPP_EVENT_DESCRIPTIONS[event]}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 sm:shrink-0">
                {savedEvent === event ? (
                  <CheckCircle2 className="h-4 w-4 text-primary" aria-hidden />
                ) : null}
                <span className="text-xs text-on-surface-variant sm:mr-1">
                  {enabled ? 'Ativo' : 'Desativado'}
                </span>
                <ToggleSwitch
                  enabled={enabled}
                  onChange={() => toggle(event)}
                  isPending={pendingEvent === event}
                  label={TRANSACTIONAL_WHATSAPP_EVENT_LABELS[event]}
                />
              </div>
            </li>
          )
        })}

        <li className="flex flex-col gap-3 bg-surface-container-low/40 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 flex items-start gap-3">
            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-warning/15 text-warning">
              <AlertTriangle className="h-4 w-4" aria-hidden />
            </span>
            <div className="min-w-0">
                <p className="text-sm font-medium text-on-surface">
                  {TRANSACTIONAL_PATIENT_FAILURE_ALERT_LABEL}
                </p>
                <p className="mt-0.5 text-xs text-on-surface-variant">
                  {TRANSACTIONAL_PATIENT_FAILURE_ALERT_DESCRIPTION}
                </p>
            </div>
          </div>
          <div className="flex items-center gap-2 sm:shrink-0">
            {savedEvent === 'failure_alert' ? (
              <CheckCircle2 className="h-4 w-4 text-primary" aria-hidden />
            ) : null}
            <span className="text-xs text-on-surface-variant sm:mr-1">
              {settings.patient_failure_alert_enabled ? 'Ativo' : 'Desativado'}
            </span>
            <ToggleSwitch
              enabled={settings.patient_failure_alert_enabled}
              onChange={toggleFailureAlert}
              isPending={pendingEvent === 'failure_alert'}
              label="Aviso de falha ao profissional"
            />
          </div>
        </li>
      </ul>
    </section>
  )
}
