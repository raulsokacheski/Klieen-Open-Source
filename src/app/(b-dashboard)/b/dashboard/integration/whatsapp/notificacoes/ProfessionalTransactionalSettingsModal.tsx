'use client'

import { useEffect, useState, useTransition } from 'react'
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
  setProfessionalTransactionalEventEnabled,
  setProfessionalTransactionalPatientFailureAlertEnabled,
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
  disabled,
  label,
}: {
  enabled: boolean
  onChange: () => void
  isPending: boolean
  disabled?: boolean
  label: string
}) {
  return (
    <button
      type="button"
      onClick={onChange}
      disabled={isPending || disabled}
      aria-checked={enabled}
      role="switch"
      aria-label={label}
      className={[
        'relative inline-flex h-7 w-14 shrink-0 items-center rounded-full transition-colors touch-manipulation focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50',
        isPending || disabled ? 'cursor-not-allowed opacity-50' : 'cursor-pointer',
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

type Props = {
  open: boolean
  professionalId: string
  professionalName: string
  initial: TransactionalWhatsAppSettings
  disabled?: boolean
  onClose: () => void
  onSaved: (settings: TransactionalWhatsAppSettings) => void
}

export function ProfessionalTransactionalSettingsModal({
  open,
  professionalId,
  professionalName,
  initial,
  disabled = false,
  onClose,
  onSaved,
}: Props) {
  const [settings, setSettings] = useState(initial)
  const [pendingKey, setPendingKey] = useState<TransactionalWhatsAppEvent | 'failure_alert' | null>(null)
  const [savedKey, setSavedKey] = useState<TransactionalWhatsAppEvent | 'failure_alert' | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [, startTransition] = useTransition()

  useEffect(() => {
    if (open) {
      setSettings(initial)
      setError(null)
      setPendingKey(null)
      setSavedKey(null)
    }
  }, [open, initial])

  useEffect(() => {
    if (!open) return
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, onClose])

  if (!open) return null

  function toggleEvent(event: TransactionalWhatsAppEvent) {
    const next = !settings[event]
    const prev = settings
    const nextSettings = { ...settings, [event]: next }
    setSettings(nextSettings)
    setPendingKey(event)
    setSavedKey(null)
    setError(null)

    startTransition(async () => {
      const res = await setProfessionalTransactionalEventEnabled(professionalId, event, next)
      setPendingKey(null)
      if ('error' in res && res.error) {
        setSettings(prev)
        setError(res.error)
        return
      }
      onSaved(nextSettings)
      setSavedKey(event)
      setTimeout(() => setSavedKey(null), 2000)
    })
  }

  function toggleFailureAlert() {
    const next = !settings.patient_failure_alert_enabled
    const prev = settings
    const nextSettings = { ...settings, patient_failure_alert_enabled: next }
    setSettings(nextSettings)
    setPendingKey('failure_alert')
    setSavedKey(null)
    setError(null)

    startTransition(async () => {
      const res = await setProfessionalTransactionalPatientFailureAlertEnabled(professionalId, next)
      setPendingKey(null)
      if ('error' in res && res.error) {
        setSettings(prev)
        setError(res.error)
        return
      }
      onSaved(nextSettings)
      setSavedKey('failure_alert')
      setTimeout(() => setSavedKey(null), 2000)
    })
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-4"
      role="presentation"
      onClick={onClose}
    >
      <div
        className="flex max-h-[min(90vh,720px)] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-outline-variant/35 bg-surface-container-lowest shadow-lg sm:rounded-2xl"
        role="dialog"
        aria-modal="true"
        aria-labelledby="professional-transactional-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3 border-b border-outline-variant/25 px-4 py-4 sm:px-5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <MessageSquare className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="professional-transactional-modal-title" className="text-base font-bold text-on-surface">
              Mensagens transacionais
            </h2>
            <p className="mt-0.5 text-xs text-on-surface-variant">{professionalName}</p>
            <p className="mt-2 text-xs leading-relaxed text-on-surface-variant">
              Configurações só para este profissional. Sobrescrevem o padrão do negócio quando desligadas aqui.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg p-1.5 text-on-surface-variant transition hover:bg-surface-container-high hover:text-on-surface"
            aria-label="Fechar"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error ? (
          <p className="mx-4 mt-3 text-xs text-error sm:mx-5">{error}</p>
        ) : null}

        <ul className="flex-1 divide-y divide-outline-variant/20 overflow-y-auto px-4 py-2 sm:px-5">
          {TRANSACTIONAL_WHATSAPP_EVENTS.map((event) => {
            const Icon = EVENT_ICONS[event]
            const enabled = settings[event]
            return (
              <li
                key={event}
                className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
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
                  {savedKey === event ? (
                    <CheckCircle2 className="h-4 w-4 text-primary" aria-hidden />
                  ) : null}
                  <span className="text-xs text-on-surface-variant sm:mr-1">
                    {enabled ? 'Ativo' : 'Desativado'}
                  </span>
                  <ToggleSwitch
                    enabled={enabled}
                    disabled={disabled}
                    isPending={pendingKey === event}
                    onChange={() => toggleEvent(event)}
                    label={`${TRANSACTIONAL_WHATSAPP_EVENT_LABELS[event]} para ${professionalName}`}
                  />
                </div>
              </li>
            )
          })}

          <li className="flex flex-col gap-3 bg-surface-container-low/40 py-3.5 sm:flex-row sm:items-center sm:justify-between">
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
              {savedKey === 'failure_alert' ? (
                <CheckCircle2 className="h-4 w-4 text-primary" aria-hidden />
              ) : null}
              <span className="text-xs text-on-surface-variant sm:mr-1">
                {settings.patient_failure_alert_enabled ? 'Ativo' : 'Desativado'}
              </span>
              <ToggleSwitch
                enabled={settings.patient_failure_alert_enabled}
                disabled={disabled}
                isPending={pendingKey === 'failure_alert'}
                onChange={toggleFailureAlert}
                label={`${TRANSACTIONAL_PATIENT_FAILURE_ALERT_LABEL} para ${professionalName}`}
              />
            </div>
          </li>
        </ul>

        <div className="border-t border-outline-variant/25 px-4 py-3 sm:px-5">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer w-full rounded-xl border border-outline-variant/40 px-4 py-2.5 text-sm font-semibold text-on-surface sm:w-auto sm:ml-auto sm:block"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  )
}
