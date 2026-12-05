'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  ExternalLink,
  Loader2,
  MessageCircle,
  RefreshCw,
  ServerCrash,
} from 'lucide-react'
import {
  adminRunEvolutionHealthCron,
  type EvolutionHealthStatusResult,
} from '@/lib/actions/admin'

type Props = {
  initial: Exclude<EvolutionHealthStatusResult, { error: string }>
}

function formatWhen(iso: string | null): string {
  if (!iso) return '—'
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    dateStyle: 'short',
    timeStyle: 'medium',
  }).format(new Date(iso))
}

function ChannelBadge({
  label,
  configured,
  icon,
}: {
  label: string
  configured: boolean
  icon: React.ReactNode
}) {
  return (
    <span
      className={[
        'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold',
        configured
          ? 'border-green-200 bg-green-50 text-green-700 dark:border-green-900/50 dark:bg-green-950/40 dark:text-green-300'
          : 'border-outline-variant/40 bg-surface-container-low text-on-surface-variant',
      ].join(' ')}
    >
      {icon}
      {label}: {configured ? 'ativo' : 'não configurado'}
    </span>
  )
}

export function EvolutionHealthMonitorPanel({ initial }: Props) {
  const router = useRouter()
  const [status, setStatus] = useState(initial)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [feedbackOk, setFeedbackOk] = useState(false)
  const [isPending, startTransition] = useTransition()

  const isOnline = status.liveAvailable
  const lastKnown = status.monitor.available

  function runCheckNow() {
    setFeedback(null)
    startTransition(async () => {
      const result = await adminRunEvolutionHealthCron()
      if ('error' in result) {
        setFeedbackOk(false)
        setFeedback(result.error)
        return
      }

      setFeedbackOk(true)
      if (result.alerted) {
        const kindLabel =
          result.alert_kind === 'recovery'
            ? 'Alerta de recuperação enviado.'
            : result.alert_kind === 'reminder'
              ? 'Lembrete de indisponibilidade enviado.'
              : 'Alerta de queda enviado.'
        setFeedback(kindLabel)
      } else if (result.skipped) {
        setFeedback('Monitor ignorado: Evolution não configurado.')
      } else {
        setFeedback(
          result.available
            ? 'Servidor online. Nenhum alerta necessário.'
            : 'Servidor offline, mas ainda dentro da pausa de 3 horas desde o último alerta.',
        )
      }

      router.refresh()
    })
  }

  return (
    <div className="rounded-2xl border border-outline-variant/30 p-4 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Bell className="h-4 w-4 text-primary" />
            <p className="text-sm font-semibold text-on-surface">Monitor de disponibilidade</p>
          </div>
          <p className="text-xs text-on-surface-variant leading-relaxed max-w-2xl">
            Verifica o servidor Evolution a cada 5 minutos. Quando cair, dispara alerta imediato no
            Discord e Telegram. Se continuar offline, reenvia a cada 3 horas.
          </p>
        </div>

        <button
          type="button"
          onClick={runCheckNow}
          disabled={isPending}
          className="inline-flex items-center gap-2 rounded-xl border border-outline-variant px-3 py-2 text-xs font-semibold text-on-surface disabled:opacity-50 cursor-pointer"
        >
          {isPending ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <RefreshCw className="h-3.5 w-3.5" />
          )}
          Verificar agora
        </button>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-outline-variant/25 bg-surface-container-low/60 p-3">
          <p className="text-[11px] font-medium text-on-surface-variant">Status ao vivo</p>
          <p
            className={[
              'mt-1 inline-flex items-center gap-1.5 text-sm font-bold',
              isOnline ? 'text-green-700 dark:text-green-300' : 'text-error',
            ].join(' ')}
          >
            {isOnline ? (
              <CheckCircle2 className="h-4 w-4" />
            ) : (
              <ServerCrash className="h-4 w-4" />
            )}
            {isOnline ? 'Online' : 'Offline'}
          </p>
        </div>

        <div className="rounded-xl border border-outline-variant/25 bg-surface-container-low/60 p-3">
          <p className="text-[11px] font-medium text-on-surface-variant">Última checagem do cron</p>
          <p className="mt-1 text-sm font-semibold text-on-surface tabular-nums">
            {formatWhen(status.monitor.last_checked_at)}
          </p>
        </div>

        <div className="rounded-xl border border-outline-variant/25 bg-surface-container-low/60 p-3">
          <p className="text-[11px] font-medium text-on-surface-variant">Último alerta enviado</p>
          <p className="mt-1 text-sm font-semibold text-on-surface tabular-nums">
            {formatWhen(status.monitor.last_alert_sent_at)}
          </p>
        </div>

        <div className="rounded-xl border border-outline-variant/25 bg-surface-container-low/60 p-3">
          <p className="text-[11px] font-medium text-on-surface-variant">Estado anterior</p>
          <p className="mt-1 text-sm font-semibold text-on-surface">
            {lastKnown === null ? 'Sem histórico' : lastKnown ? 'Online' : 'Offline'}
          </p>
        </div>
      </div>

      {!isOnline ? (
        <div className="rounded-xl border border-error/30 bg-error-container/20 px-3 py-2.5 text-xs text-on-surface flex items-start gap-2">
          <AlertTriangle className="h-4 w-4 text-error shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">Servidor indisponível — mesmo estado da tela dos consultórios.</p>
            <p className="mt-1 text-on-surface-variant">
              Reinicie o serviço <span className="font-mono">evolution</span> no Coolify (projeto evo) ou
              valide URL/API key abaixo.
            </p>
          </div>
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <ChannelBadge
          label="Discord"
          configured={status.channels.discord}
          icon={<MessageCircle className="h-3 w-3" />}
        />
        <ChannelBadge
          label="Telegram"
          configured={status.channels.telegram}
          icon={<MessageCircle className="h-3 w-3" />}
        />
      </div>

      <div className="flex flex-wrap gap-3 text-xs">
        <Link
          href="/admin/integracao/whatsapp/conexao"
          className="inline-flex items-center gap-1 font-semibold text-primary hover:underline cursor-pointer"
        >
          Conexão WhatsApp
          <ExternalLink className="h-3 w-3" />
        </Link>
        <Link
          href="/admin/monitoramento?type=server_lifecycle"
          className="inline-flex items-center gap-1 font-semibold text-primary hover:underline cursor-pointer"
        >
          Logs de lifecycle
          <ExternalLink className="h-3 w-3" />
        </Link>
      </div>

      {feedback ? (
        <p
          className={[
            'text-xs',
            feedbackOk ? 'text-green-700 dark:text-green-300' : 'text-error',
          ].join(' ')}
        >
          {feedback}
        </p>
      ) : null}
    </div>
  )
}
