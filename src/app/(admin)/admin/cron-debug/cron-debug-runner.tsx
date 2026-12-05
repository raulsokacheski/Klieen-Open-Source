'use client'

import { useState, useTransition } from 'react'
import { Play, Loader2, CheckCircle2, AlertCircle } from 'lucide-react'
import { adminRunMarkLateSchedulesCron, adminRunPurgeVerificationDocumentsCron, adminRunSendAdvanceRemindersCron, adminRunSendProfessionalAgendaPreviewCron, adminRunSendReturnRemindersCron, adminRunExpireAsaasPendingCheckoutsCron, adminRunEvolutionHealthCron } from '@/lib/actions/admin'

export function CronDebugRunner() {
  const [isPendingLate, startLate] = useTransition()
  const [updatedLate, setUpdatedLate] = useState<number | null>(null)
  const [errorLate, setErrorLate] = useState<string | null>(null)

  const [isPendingReminders, startReminders] = useTransition()
  const [reminderResult, setReminderResult] = useState<{
    sent_24h: number
    sent_near: number
    skipped: number
    errors: number
  } | null>(null)
  const [errorReminders, setErrorReminders] = useState<string | null>(null)

  const [isPendingAgendaPreview, startAgendaPreview] = useTransition()
  const [agendaPreviewResult, setAgendaPreviewResult] = useState<{
    sent: number
    skipped: number
    errors: number
  } | null>(null)
  const [errorAgendaPreview, setErrorAgendaPreview] = useState<string | null>(null)

  const [isPendingPurge, startPurge] = useTransition()
  const [purgeResult, setPurgeResult] = useState<{
    scanned: number
    deleted: number
    storage_errors: number
    db_errors: number
  } | null>(null)
  const [errorPurge, setErrorPurge] = useState<string | null>(null)

  const [isPendingReturnReminders, startReturnReminders] = useTransition()
  const [returnReminderResult, setReturnReminderResult] = useState<{
    sent: number
    marked_due: number
    skipped: number
    errors: number
  } | null>(null)
  const [errorReturnReminders, setErrorReturnReminders] = useState<string | null>(null)

  const [isPendingAsaasExpiry, startAsaasExpiry] = useTransition()
  const [asaasExpiryResult, setAsaasExpiryResult] = useState<{
    scanned: number
    expired: number
    errors: number
  } | null>(null)
  const [errorAsaasExpiry, setErrorAsaasExpiry] = useState<string | null>(null)

  const [isPendingEvolutionHealth, startEvolutionHealth] = useTransition()
  const [evolutionHealthResult, setEvolutionHealthResult] = useState<{
    available: boolean
    alerted: boolean
    alert_kind?: 'down' | 'reminder' | 'recovery'
    skipped: boolean
  } | null>(null)
  const [errorEvolutionHealth, setErrorEvolutionHealth] = useState<string | null>(null)

  function runLateCronNow() {
    setErrorLate(null)
    startLate(async () => {
      const result = await adminRunMarkLateSchedulesCron()
      if ('error' in result) {
        setErrorLate(result.error)
        setUpdatedLate(null)
        return
      }
      setUpdatedLate(result.updated)
    })
  }

  function runAdvanceRemindersNow() {
    setErrorReminders(null)
    startReminders(async () => {
      const result = await adminRunSendAdvanceRemindersCron()
      if ('error' in result) {
        setErrorReminders(result.error)
        setReminderResult(null)
        return
      }
      setReminderResult({
        sent_24h: result.sent_24h,
        sent_near: result.sent_near,
        skipped: result.skipped,
        errors: result.errors,
      })
    })
  }

  function runAgendaPreviewNow() {
    setErrorAgendaPreview(null)
    startAgendaPreview(async () => {
      const result = await adminRunSendProfessionalAgendaPreviewCron()
      if ('error' in result) {
        setErrorAgendaPreview(result.error)
        setAgendaPreviewResult(null)
        return
      }
      setAgendaPreviewResult({
        sent: result.sent,
        skipped: result.skipped,
        errors: result.errors,
      })
    })
  }

  function runReturnRemindersNow() {
    setErrorReturnReminders(null)
    startReturnReminders(async () => {
      const result = await adminRunSendReturnRemindersCron()
      if ('error' in result) {
        setErrorReturnReminders(result.error)
        setReturnReminderResult(null)
        return
      }
      setReturnReminderResult({
        sent: result.sent,
        marked_due: result.marked_due,
        skipped: result.skipped,
        errors: result.errors,
      })
    })
  }

  function runVerificationPurgeNow() {
    setErrorPurge(null)
    startPurge(async () => {
      const result = await adminRunPurgeVerificationDocumentsCron()
      if ('error' in result) {
        setErrorPurge(result.error)
        setPurgeResult(null)
        return
      }
      setPurgeResult({
        scanned: result.scanned,
        deleted: result.deleted,
        storage_errors: result.storage_errors,
        db_errors: result.db_errors,
      })
    })
  }

  function runAsaasCheckoutExpiryNow() {
    setErrorAsaasExpiry(null)
    startAsaasExpiry(async () => {
      const result = await adminRunExpireAsaasPendingCheckoutsCron()
      if ('error' in result) {
        setErrorAsaasExpiry(result.error)
        setAsaasExpiryResult(null)
        return
      }
      setAsaasExpiryResult({
        scanned: result.scanned,
        expired: result.expired,
        errors: result.errors,
      })
    })
  }

  function runEvolutionHealthNow() {
    setErrorEvolutionHealth(null)
    startEvolutionHealth(async () => {
      const result = await adminRunEvolutionHealthCron()
      if ('error' in result) {
        setErrorEvolutionHealth(result.error)
        setEvolutionHealthResult(null)
        return
      }
      setEvolutionHealthResult({
        available: result.available,
        alerted: result.alerted,
        alert_kind: result.alert_kind,
        skipped: result.skipped,
      })
    })
  }

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-surface-container-low dark:bg-surface-container p-5 space-y-4">
        <div>
          <p className="text-sm font-semibold text-on-surface">Marcar atrasados</p>
          <p className="text-xs text-outline mt-1">
            Executa a lógica que marca agendamentos atrasados como &quot;late&quot;.
          </p>
        </div>

        <button
          type="button"
          onClick={runLateCronNow}
          disabled={isPendingLate}
          className="inline-flex cursor-pointer items-center gap-2 px-4 h-10 rounded-xl bg-primary text-on-primary text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-50"
        >
          {isPendingLate ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
          {isPendingLate ? 'Executando…' : 'Marcar atrasados agora'}
        </button>

        {errorLate && (
          <p className="text-xs text-error bg-error/10 px-3 py-2 rounded-lg flex items-center gap-2">
            <AlertCircle className="w-3.5 h-3.5" />
            {errorLate}
          </p>
        )}

        {updatedLate !== null && !errorLate && (
          <p className="text-xs text-primary bg-primary/10 px-3 py-2 rounded-lg flex items-center gap-2">
            <CheckCircle2 className="w-3.5 h-3.5" />
            Sucesso: {updatedLate}{' '}
            {updatedLate === 1 ? 'agendamento marcado como atrasado' : 'agendamentos marcados como atrasados'}.
          </p>
        )}
      </div>

      <div className="rounded-2xl bg-surface-container-low dark:bg-surface-container p-5 space-y-4">
        <div>
          <p className="text-sm font-semibold text-on-surface">Lembretes antecipados (WhatsApp)</p>
          <p className="text-xs text-outline mt-1">
            Executa o cron de lembretes automáticos (24h + antes da consulta). Em produção roda a cada
            15 minutos via Vercel Cron. Para testar o lembrete &quot;perto&quot;: agendamento confirmado,
            automático ligado, e horário da consulta dentro do prazo configurado no painel (ex.: 1h antes).
          </p>
        </div>

        <button
          type="button"
          onClick={runAdvanceRemindersNow}
          disabled={isPendingReminders}
          className="inline-flex cursor-pointer items-center gap-2 px-4 h-10 rounded-xl bg-primary text-on-primary text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-50"
        >
          {isPendingReminders ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
          {isPendingReminders ? 'Executando…' : 'Enviar lembretes agora'}
        </button>

        {errorReminders && (
          <p className="text-xs text-error bg-error/10 px-3 py-2 rounded-lg flex items-center gap-2">
            <AlertCircle className="w-3.5 h-3.5" />
            {errorReminders}
          </p>
        )}

        {reminderResult && !errorReminders && (
          <p className="text-xs text-primary bg-primary/10 px-3 py-2 rounded-lg flex items-center gap-2">
            <CheckCircle2 className="w-3.5 h-3.5" />
            24h: {reminderResult.sent_24h} · perto: {reminderResult.sent_near} · ignorados:{' '}
            {reminderResult.skipped} · erros: {reminderResult.errors}
          </p>
        )}
      </div>

      <div className="rounded-2xl bg-surface-container-low dark:bg-surface-container p-5 space-y-4">
        <div>
          <p className="text-sm font-semibold text-on-surface">Aviso de agenda (WhatsApp ao profissional)</p>
          <p className="text-xs text-outline mt-1">
            Resumo do dia seguinte (quantidade + horários). Em produção às 18h BRT via{' '}
            <span className="font-mono">/api/internal/cron/send-professional-agenda-preview</span>.
            O teste aqui ignora a janela horária.
          </p>
        </div>

        <button
          type="button"
          onClick={runAgendaPreviewNow}
          disabled={isPendingAgendaPreview}
          className="inline-flex cursor-pointer items-center gap-2 px-4 h-10 rounded-xl bg-primary text-on-primary text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-50"
        >
          {isPendingAgendaPreview ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
          {isPendingAgendaPreview ? 'Executando…' : 'Enviar avisos de agenda agora'}
        </button>

        {errorAgendaPreview && (
          <p className="text-xs text-error bg-error/10 px-3 py-2 rounded-lg flex items-center gap-2">
            <AlertCircle className="w-3.5 h-3.5" />
            {errorAgendaPreview}
          </p>
        )}

        {agendaPreviewResult && !errorAgendaPreview && (
          <p className="text-xs text-primary bg-primary/10 px-3 py-2 rounded-lg flex items-center gap-2">
            <CheckCircle2 className="w-3.5 h-3.5" />
            enviados: {agendaPreviewResult.sent} · ignorados: {agendaPreviewResult.skipped} · erros:{' '}
            {agendaPreviewResult.errors}
          </p>
        )}
      </div>

      <div className="rounded-2xl bg-surface-container-low dark:bg-surface-container p-5 space-y-4">
        <div>
          <p className="text-sm font-semibold text-on-surface">Retornos pós-consulta (WhatsApp)</p>
          <p className="text-xs text-outline mt-1">
            Notifica pacientes cujo prazo de retorno foi atingido. Em produção 1x/dia via{' '}
            <span className="font-mono">/api/internal/cron/send-return-reminders</span>.
          </p>
        </div>

        <button
          type="button"
          onClick={runReturnRemindersNow}
          disabled={isPendingReturnReminders}
          className="inline-flex cursor-pointer items-center gap-2 px-4 h-10 rounded-xl bg-primary text-on-primary text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-50"
        >
          {isPendingReturnReminders ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
          {isPendingReturnReminders ? 'Executando…' : 'Processar retornos agora'}
        </button>

        {errorReturnReminders && (
          <p className="text-xs text-error bg-error/10 px-3 py-2 rounded-lg flex items-center gap-2">
            <AlertCircle className="w-3.5 h-3.5" />
            {errorReturnReminders}
          </p>
        )}

        {returnReminderResult && !errorReturnReminders && (
          <p className="text-xs text-primary bg-primary/10 px-3 py-2 rounded-lg flex items-center gap-2">
            <CheckCircle2 className="w-3.5 h-3.5" />
            enviados: {returnReminderResult.sent} · marcados vencidos: {returnReminderResult.marked_due} ·
            ignorados: {returnReminderResult.skipped} · erros: {returnReminderResult.errors}
          </p>
        )}
      </div>

      <div className="rounded-2xl bg-surface-container-low dark:bg-surface-container p-5 space-y-4">
        <div>
          <p className="text-sm font-semibold text-on-surface">Purge de documentos de verificação</p>
          <p className="text-xs text-outline mt-1">
            Remove arquivos de titularidade após retenção: 7 dias (aprovado), 30 dias (pendente), 90 dias
            (suspenso). Recomendado diariamente via{' '}
            <span className="font-mono">/api/internal/cron/purge-verification-documents</span>.
          </p>
        </div>

        <button
          type="button"
          onClick={runVerificationPurgeNow}
          disabled={isPendingPurge}
          className="inline-flex cursor-pointer items-center gap-2 px-4 h-10 rounded-xl bg-primary text-on-primary text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-50"
        >
          {isPendingPurge ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
          {isPendingPurge ? 'Executando…' : 'Executar purge agora'}
        </button>

        {errorPurge && (
          <p className="text-xs text-error bg-error/10 px-3 py-2 rounded-lg flex items-center gap-2">
            <AlertCircle className="w-3.5 h-3.5" />
            {errorPurge}
          </p>
        )}

        {purgeResult && !errorPurge && (
          <p className="text-xs text-primary bg-primary/10 px-3 py-2 rounded-lg flex items-center gap-2">
            <CheckCircle2 className="w-3.5 h-3.5" />
            analisados: {purgeResult.scanned} · removidos: {purgeResult.deleted} · erros storage:{' '}
            {purgeResult.storage_errors} · erros db: {purgeResult.db_errors}
          </p>
        )}
      </div>

      <div className="rounded-2xl bg-surface-container-low dark:bg-surface-container p-5 space-y-4">
        <div>
          <p className="text-sm font-semibold text-on-surface">Checkout Asaas expirado (24h)</p>
          <p className="text-xs text-outline mt-1">
            Cancela cobranças pendentes após 24h sem pagamento e remove assinatura não confirmada.
            Em produção a cada 1 hora via{' '}
            <span className="font-mono">/api/internal/cron/expire-asaas-pending-checkouts</span>.
          </p>
        </div>

        <button
          type="button"
          onClick={runAsaasCheckoutExpiryNow}
          disabled={isPendingAsaasExpiry}
          className="inline-flex cursor-pointer items-center gap-2 px-4 h-10 rounded-xl bg-primary text-on-primary text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-50"
        >
          {isPendingAsaasExpiry ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
          {isPendingAsaasExpiry ? 'Executando…' : 'Expirar checkouts Asaas agora'}
        </button>

        {errorAsaasExpiry && (
          <p className="text-xs text-error bg-error/10 px-3 py-2 rounded-lg flex items-center gap-2">
            <AlertCircle className="w-3.5 h-3.5" />
            {errorAsaasExpiry}
          </p>
        )}

        {asaasExpiryResult && !errorAsaasExpiry && (
          <p className="text-xs text-primary bg-primary/10 px-3 py-2 rounded-lg flex items-center gap-2">
            <CheckCircle2 className="w-3.5 h-3.5" />
            analisados: {asaasExpiryResult.scanned} · expirados: {asaasExpiryResult.expired} · erros:{' '}
            {asaasExpiryResult.errors}
          </p>
        )}
      </div>

      <div className="rounded-2xl bg-surface-container-low dark:bg-surface-container p-5 space-y-4">
        <div>
          <p className="text-sm font-semibold text-on-surface">Monitor Evolution (WhatsApp)</p>
          <p className="text-xs text-outline mt-1">
            Verifica se o servidor Evolution responde e envia alertas Discord/Telegram. Em produção a
            cada 5 min via{' '}
            <span className="font-mono">/api/internal/cron/check-evolution-health</span>.
          </p>
        </div>

        <button
          type="button"
          onClick={runEvolutionHealthNow}
          disabled={isPendingEvolutionHealth}
          className="inline-flex cursor-pointer items-center gap-2 px-4 h-10 rounded-xl bg-primary text-on-primary text-sm font-medium hover:opacity-90 transition-opacity disabled:opacity-50"
        >
          {isPendingEvolutionHealth ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Play className="w-4 h-4" />
          )}
          {isPendingEvolutionHealth ? 'Executando…' : 'Verificar Evolution agora'}
        </button>

        {errorEvolutionHealth && (
          <p className="text-xs text-error bg-error/10 px-3 py-2 rounded-lg flex items-center gap-2">
            <AlertCircle className="w-3.5 h-3.5" />
            {errorEvolutionHealth}
          </p>
        )}

        {evolutionHealthResult && !errorEvolutionHealth && (
          <p className="text-xs text-primary bg-primary/10 px-3 py-2 rounded-lg flex items-center gap-2">
            <CheckCircle2 className="w-3.5 h-3.5" />
            {evolutionHealthResult.available ? 'online' : 'offline'} · alerta:{' '}
            {evolutionHealthResult.alerted
              ? evolutionHealthResult.alert_kind ?? 'sim'
              : 'não'}{' '}
            · ignorado: {evolutionHealthResult.skipped ? 'sim' : 'não'}
          </p>
        )}
      </div>
    </div>
  )
}
