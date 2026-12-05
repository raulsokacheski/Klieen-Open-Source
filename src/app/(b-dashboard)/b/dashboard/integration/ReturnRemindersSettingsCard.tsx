'use client'

import Link from 'next/link'
import { useState, useTransition } from 'react'
import { CalendarClock, CheckCircle2 } from 'lucide-react'
import {
  setReturnReminderDefaultInterval,
  setReturnReminderIntervals,
  setReturnReminderWhatsappEnabled,
  setReturnRemindersEnabled,
} from '@/lib/actions/return-reminders'
import {
  periodLabelMonths,
  RETURN_REMINDER_INTERVALS,
  type ReturnReminderIntervalMonths,
  type ReturnReminderSettings,
} from '@/lib/notifications/return-reminder-utils'
import { PlanProSectionBadge } from '@/components/plans/PlanProSectionBadge'

function ToggleSwitch({
  enabled,
  onChange,
  isPending,
  disabled = false,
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
        isPending || disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer',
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

export function ReturnRemindersSettingsCard({
  initial,
  canEdit = true,
}: {
  initial: ReturnReminderSettings
  canEdit?: boolean
}) {
  const [enabled, setEnabled] = useState(initial.return_reminders_enabled)
  const [whatsappEnabled, setWhatsappEnabled] = useState(initial.return_reminder_whatsapp_enabled)
  const [defaultInterval, setDefaultInterval] = useState(initial.return_reminder_default_interval_months)
  const [intervals, setIntervals] = useState<ReturnReminderIntervalMonths[]>(
    initial.return_reminder_intervals,
  )
  const [pendingKey, setPendingKey] = useState<string | null>(null)
  const [savedKey, setSavedKey] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [, startTransition] = useTransition()

  function runSave(key: string, action: () => Promise<{ error?: string } | { success: true }>, rollback?: () => void) {
    setPendingKey(key)
    setSavedKey(null)
    setError(null)
    startTransition(async () => {
      const res = await action()
      setPendingKey(null)
      if ('error' in res && res.error) {
        rollback?.()
        setError(res.error)
        return
      }
      setSavedKey(key)
      setTimeout(() => setSavedKey(null), 2000)
    })
  }

  const toggleEnabled = () => {
    if (!canEdit) return
    const next = !enabled
    setEnabled(next)
    runSave('enabled', () => setReturnRemindersEnabled(next), () => setEnabled(!next))
  }

  const toggleWhatsapp = () => {
    if (!canEdit || !enabled) return
    const next = !whatsappEnabled
    setWhatsappEnabled(next)
    runSave('whatsapp', () => setReturnReminderWhatsappEnabled(next), () => setWhatsappEnabled(!next))
  }

  const onDefaultChange = (value: ReturnReminderIntervalMonths) => {
    if (!canEdit) return
    const prev = defaultInterval
    setDefaultInterval(value)
    runSave('default', () => setReturnReminderDefaultInterval(value), () => setDefaultInterval(prev))
  }

  const toggleInterval = (month: ReturnReminderIntervalMonths) => {
    if (!canEdit) return
    const has = intervals.includes(month)
    const next = has
      ? intervals.filter((m) => m !== month)
      : [...intervals, month].sort((a, b) => a - b)
    if (next.length === 0) {
      setError('Mantenha ao menos um intervalo disponível.')
      return
    }
    const prev = intervals
    setIntervals(next)
    if (!next.includes(defaultInterval)) {
      setDefaultInterval(next[next.length - 1]!)
    }
    runSave(`interval-${month}`, () => setReturnReminderIntervals(next), () => setIntervals(prev))
  }

  return (
    <section className="rounded-2xl border border-outline-variant/35 bg-surface-container-lowest p-4 shadow-sm sm:p-5">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <CalendarClock className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-on-surface flex items-center gap-1.5">
            Lembretes de retorno pós-consulta
            {!canEdit ? <PlanProSectionBadge /> : null}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-on-surface-variant">
            Programa retornos em 1, 3, 6 ou 12 meses no check-out. Relatório interno sempre ativo; WhatsApp
            automático ao paciente é opcional.
          </p>
        </div>
      </div>

      <div className="mt-5 flex items-center justify-between gap-4 border-t border-outline-variant/25 pt-4">
        <div>
          <p className="text-sm font-medium text-on-surface">Retornos programados ativos</p>
          <p className="mt-0.5 text-xs text-on-surface-variant">
            {enabled ? 'Profissionais podem definir retorno no check-out' : 'Módulo desligado na clínica'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {savedKey === 'enabled' ? <CheckCircle2 className="h-4 w-4 text-primary" aria-hidden /> : null}
          <ToggleSwitch
            enabled={enabled}
            onChange={toggleEnabled}
            isPending={pendingKey === 'enabled'}
            disabled={!canEdit}
            label="Retornos programados"
          />
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between gap-4 border-t border-outline-variant/25 pt-4">
        <div>
          <p className="text-sm font-medium text-on-surface">WhatsApp automático ao paciente</p>
          <p className="mt-0.5 text-xs text-on-surface-variant">
            Envia mensagem quando o prazo de retorno é atingido
          </p>
        </div>
        <div className="flex items-center gap-2">
          {savedKey === 'whatsapp' ? <CheckCircle2 className="h-4 w-4 text-primary" aria-hidden /> : null}
          <ToggleSwitch
            enabled={whatsappEnabled}
            onChange={toggleWhatsapp}
            isPending={pendingKey === 'whatsapp'}
            disabled={!canEdit || !enabled}
            label="WhatsApp de retorno"
          />
        </div>
      </div>

      <div className="mt-4 space-y-3 border-t border-outline-variant/25 pt-4">
        <p className="text-sm font-medium text-on-surface">Intervalos disponíveis no check-out</p>
        <div className="flex flex-wrap gap-2">
          {RETURN_REMINDER_INTERVALS.map((month) => {
            const active = intervals.includes(month)
            return (
              <button
                key={month}
                type="button"
                disabled={!canEdit || pendingKey?.startsWith('interval-')}
                onClick={() => toggleInterval(month)}
                className={[
                  'cursor-pointer rounded-xl border px-3 py-1.5 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50',
                  active
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-outline-variant/40 bg-surface-container text-on-surface-variant hover:border-outline-variant',
                ].join(' ')}
              >
                {periodLabelMonths(month)}
              </button>
            )
          })}
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <label htmlFor="return-default-interval" className="text-sm font-medium text-on-surface">
            Intervalo padrão
          </label>
          <p className="mt-0.5 text-xs text-on-surface-variant">Pré-selecionado no check-out</p>
        </div>
        <div className="flex items-center gap-2">
          {savedKey === 'default' ? <CheckCircle2 className="h-4 w-4 text-primary" aria-hidden /> : null}
          <select
            id="return-default-interval"
            value={defaultInterval}
            disabled={!canEdit || !enabled || pendingKey === 'default'}
            onChange={(e) => onDefaultChange(Number(e.target.value) as ReturnReminderIntervalMonths)}
            className="min-h-[40px] cursor-pointer rounded-xl border border-outline-variant/40 bg-surface-container px-3 py-2 text-sm text-on-surface disabled:cursor-not-allowed disabled:opacity-50"
          >
            {intervals.map((month) => (
              <option key={month} value={month}>
                {periodLabelMonths(month)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error ? <p className="mt-3 text-xs text-error">{error}</p> : null}

      <p className="mt-4 text-xs text-on-surface-variant">
        Veja pacientes com retorno vencido em{' '}
        <Link href="/b/dashboard/reports/retornos" className="cursor-pointer font-semibold text-primary hover:underline">
          Relatórios → Retornos
        </Link>
        . Personalize o texto em{' '}
        <Link
          href="/b/dashboard/integration/whatsapp/textos"
          className="cursor-pointer font-semibold text-primary hover:underline"
        >
          Textos WhatsApp
        </Link>
        .
      </p>
    </section>
  )
}
