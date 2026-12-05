'use client'

import Link from 'next/link'
import { useState, useTransition } from 'react'
import { BellRing, CheckCircle2, Clock, CalendarDays } from 'lucide-react'
import {
  setAdvanceReminderNearMinutes,
  setAdvanceRemindersEnabled,
  setAgendaPreviewEnabled,
} from '@/lib/actions/advance-reminders'
import {
  ADVANCE_REMINDER_NEAR_OPTIONS,
  ADVANCE_REMINDER_NEAR_VARIATION_MINUTES,
  minutesBeforeLabel,
  type AdvanceReminderSettings,
} from '@/lib/notifications/advance-reminder-utils'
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

export function AdvanceRemindersSettingsCard({
  initial,
  canEditAgendaPreview = true,
}: {
  initial: AdvanceReminderSettings
  canEditAgendaPreview?: boolean
}) {
  const [enabled, setEnabled] = useState(initial.advance_reminders_enabled)
  const [nearMinutes, setNearMinutes] = useState(initial.advance_reminder_near_minutes)
  const [agendaPreviewEnabled, setAgendaPreviewEnabledState] = useState(initial.agenda_preview_enabled)
  const [pendingMain, startMain] = useTransition()
  const [pendingNear, startNear] = useTransition()
  const [pendingAgendaPreview, startAgendaPreview] = useTransition()
  const [savedMain, setSavedMain] = useState(false)
  const [savedNear, setSavedNear] = useState(false)
  const [savedAgendaPreview, setSavedAgendaPreview] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const toggleEnabled = () => {
    const next = !enabled
    setEnabled(next)
    setSavedMain(false)
    setError(null)
    startMain(async () => {
      const res = await setAdvanceRemindersEnabled(next)
      if ('error' in res && res.error) {
        setEnabled(!next)
        setError(res.error)
      } else {
        setSavedMain(true)
        setTimeout(() => setSavedMain(false), 2000)
      }
    })
  }

  const onNearChange = (value: number) => {
    const prev = nearMinutes
    setNearMinutes(value as AdvanceReminderSettings['advance_reminder_near_minutes'])
    setSavedNear(false)
    setError(null)
    startNear(async () => {
      const res = await setAdvanceReminderNearMinutes(value)
      if ('error' in res && res.error) {
        setNearMinutes(prev)
        setError(res.error)
      } else {
        setSavedNear(true)
        setTimeout(() => setSavedNear(false), 2000)
      }
    })
  }

  const toggleAgendaPreview = () => {
    if (!canEditAgendaPreview) return
    const next = !agendaPreviewEnabled
    setAgendaPreviewEnabledState(next)
    setSavedAgendaPreview(false)
    setError(null)
    startAgendaPreview(async () => {
      const res = await setAgendaPreviewEnabled(next)
      if ('error' in res && res.error) {
        setAgendaPreviewEnabledState(!next)
        setError(res.error)
      } else {
        setSavedAgendaPreview(true)
        setTimeout(() => setSavedAgendaPreview(false), 2000)
      }
    })
  }

  return (
    <section className="rounded-2xl border border-outline-variant/35 bg-surface-container-lowest p-4 shadow-sm sm:p-5">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <BellRing className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-on-surface">Lembretes automáticos</p>
          <p className="mt-1 text-xs leading-relaxed text-on-surface-variant">
            Envia WhatsApp ao paciente ~24h antes da consulta e outro lembrete no prazo escolhido abaixo
            (horário de Brasília). O sistema verifica a cada 15 minutos; se o cron atrasar, o lembrete
            ainda é enviado até o horário da consulta. Ajuste por profissional na lista abaixo.
          </p>
        </div>
      </div>

      <div className="mt-5 flex items-center justify-between gap-4 border-t border-outline-variant/25 pt-4">
        <div>
          <p className="text-sm font-medium text-on-surface flex items-center gap-1.5">
            <CalendarDays className="h-4 w-4 text-on-surface-variant" aria-hidden />
            Aviso de agenda para profissionais
            {!canEditAgendaPreview ? <PlanProSectionBadge /> : null}
          </p>
          <p className="mt-0.5 text-xs text-on-surface-variant">
            {canEditAgendaPreview
              ? agendaPreviewEnabled
                ? 'Às 18h envia resumo do dia seguinte (quantidade e horários) — só quando há consultas'
                : 'Profissionais não recebem resumo automático da agenda'
              : 'Disponível no plano Pro — resumo diário da agenda para profissionais.'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {savedAgendaPreview ? <CheckCircle2 className="h-4 w-4 text-primary" aria-hidden /> : null}
          <ToggleSwitch
            enabled={agendaPreviewEnabled}
            onChange={toggleAgendaPreview}
            isPending={pendingAgendaPreview}
            disabled={!canEditAgendaPreview}
            label="Aviso de agenda para profissionais"
          />
        </div>
      </div>

      <div className="mt-4 flex items-center justify-between gap-4 border-t border-outline-variant/25 pt-4">
        <div>
          <p className="text-sm font-medium text-on-surface">Lembretes automáticos ativos</p>
          <p className="mt-0.5 text-xs text-on-surface-variant">
            {enabled ? 'Inclui lembrete de 24h + lembrete antes da consulta' : 'Nenhum lembrete automático'}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {savedMain ? <CheckCircle2 className="h-4 w-4 text-primary" aria-hidden /> : null}
          <ToggleSwitch
            enabled={enabled}
            onChange={toggleEnabled}
            isPending={pendingMain}
            label="Lembretes automáticos"
          />
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0 flex-1">
          <label htmlFor="advance-near-minutes" className="flex items-center gap-1.5 text-sm font-medium text-on-surface">
            <Clock className="h-4 w-4 text-on-surface-variant" aria-hidden />
            Lembrete antes da consulta
          </label>
          <p className="mt-0.5 text-xs text-on-surface-variant">
            Dispara quando faltam esse tempo para a consulta. O texto da mensagem usa o tempo real
            restante no momento do envio.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {savedNear ? <CheckCircle2 className="h-4 w-4 text-primary" aria-hidden /> : null}
          <select
            id="advance-near-minutes"
            value={nearMinutes}
            disabled={!enabled || pendingNear}
            onChange={(e) => onNearChange(Number(e.target.value))}
            className="min-h-[40px] cursor-pointer rounded-xl border border-outline-variant/40 bg-surface-container px-3 py-2 text-sm text-on-surface disabled:cursor-not-allowed disabled:opacity-50"
          >
            {ADVANCE_REMINDER_NEAR_OPTIONS.map((minutes) => (
              <option key={minutes} value={minutes}>
                {minutesBeforeLabel(minutes)} antes
              </option>
            ))}
          </select>
        </div>
      </div>

      {enabled ? (
        <p className="mt-3 rounded-xl border border-outline-variant/30 bg-surface-container-low px-3 py-2.5 text-xs leading-relaxed text-on-surface-variant">
          O envio automático é verificado a cada {ADVANCE_REMINDER_NEAR_VARIATION_MINUTES} minutos. Com{' '}
          <span className="font-medium text-on-surface">{minutesBeforeLabel(nearMinutes)}</span> selecionado,
          o aviso pode chegar com até {ADVANCE_REMINDER_NEAR_VARIATION_MINUTES} minutos a mais ou a menos do
          prazo configurado.
        </p>
      ) : null}

      {error ? (
        <p className="mt-3 text-xs text-error">{error}</p>
      ) : null}

      <p className="mt-4 text-xs text-on-surface-variant">
        Personalize os textos em{' '}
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
