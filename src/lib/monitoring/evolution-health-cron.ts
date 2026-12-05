import 'server-only'

import { getManagedEvolutionConfig } from '@/lib/messaging/providers/evolution/config-managed'
import { pingManagedEvolutionServer } from '@/lib/messaging/providers/evolution/instances'
import {
  EVOLUTION_HEALTH_ALERT_COOLDOWN_MS,
  loadEvolutionHealthMonitorState,
  saveEvolutionHealthMonitorState,
  type EvolutionHealthMonitorState,
} from '@/lib/monitoring/evolution-health-state'
import { logMonitorSafe } from '@/lib/monitoring/server'
import {
  getOpsAlertChannelConfig,
  sendOpsAlert,
  type OpsAlertDeliveryResult,
} from '@/lib/notifications/ops-alert-channels'

export type EvolutionHealthCronResult = {
  skipped: boolean
  reason?: string
  available: boolean
  alerted: boolean
  alert_kind?: 'down' | 'reminder' | 'recovery'
  channels?: OpsAlertDeliveryResult[]
  state: EvolutionHealthMonitorState
}

function formatBrt(iso: string): string {
  return new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    dateStyle: 'short',
    timeStyle: 'medium',
  }).format(new Date(iso))
}

function shouldSendOutageAlert(
  previous: EvolutionHealthMonitorState,
  nowMs: number,
): { send: boolean; kind: 'down' | 'reminder' } {
  const wasAvailable = previous.available !== false

  if (wasAvailable) {
    return { send: true, kind: 'down' }
  }

  if (!previous.last_alert_sent_at) {
    return { send: true, kind: 'reminder' }
  }

  const lastAlertMs = Date.parse(previous.last_alert_sent_at)
  if (!Number.isFinite(lastAlertMs)) {
    return { send: true, kind: 'reminder' }
  }

  if (nowMs - lastAlertMs >= EVOLUTION_HEALTH_ALERT_COOLDOWN_MS) {
    return { send: true, kind: 'reminder' }
  }

  return { send: false, kind: 'reminder' }
}

function buildOutagePayload(params: {
  kind: 'down' | 'reminder'
  baseUrl: string | null
  detectedAt: string
  consecutiveFailures: number
}) {
  const isFirst = params.kind === 'down'
  const title = isFirst
    ? 'Servidor WhatsApp (Evolution) OFFLINE'
    : 'Servidor WhatsApp ainda OFFLINE (lembrete)'

  return {
    title,
    severity: isFirst ? ('down' as const) : ('reminder' as const),
    bodyLines: [
      `Detectado em: ${formatBrt(params.detectedAt)} (horário de Brasília)`,
      params.baseUrl ? `URL Evolution: ${params.baseUrl}` : 'URL Evolution: (não configurada)',
      'Impacto: consultórios veem "Serviço indisponível no momento" nas integrações WhatsApp.',
      `Falhas consecutivas no monitor: ${params.consecutiveFailures}`,
      '',
      'Onde verificar:',
      '• Admin KLIEEN → Integração WhatsApp → Servidor',
      '• Coolify → projeto evo → serviço evolution',
      '',
      isFirst
        ? 'Próximo lembrete automático em 3 horas se o serviço não normalizar.'
        : 'Este é um lembrete periódico (a cada 3 horas enquanto offline).',
    ],
  }
}

function buildRecoveryPayload(params: { baseUrl: string | null; recoveredAt: string }) {
  return {
    title: 'Servidor WhatsApp (Evolution) voltou ao normal',
    severity: 'recovery' as const,
    bodyLines: [
      `Normalizado em: ${formatBrt(params.recoveredAt)} (horário de Brasília)`,
      params.baseUrl ? `URL Evolution: ${params.baseUrl}` : 'URL Evolution: (não configurada)',
      'Os consultórios devem voltar a ver o servidor online na integração WhatsApp.',
    ],
  }
}

export async function runEvolutionHealthCron(): Promise<EvolutionHealthCronResult> {
  const nowIso = new Date().toISOString()
  const nowMs = Date.parse(nowIso)
  const previous = await loadEvolutionHealthMonitorState()

  const managed = await getManagedEvolutionConfig()
  if (!managed) {
    const state: EvolutionHealthMonitorState = {
      ...previous,
      available: null,
      last_checked_at: nowIso,
    }
    await saveEvolutionHealthMonitorState(state)
    return { skipped: true, reason: 'not_configured', available: false, alerted: false, state }
  }

  const available = await pingManagedEvolutionServer(managed)
  let alerted = false
  let alertKind: EvolutionHealthCronResult['alert_kind']
  let channels: OpsAlertDeliveryResult[] | undefined

  if (available) {
    const wasDown = previous.available === false
    let lastRecoveryNotifiedAt = previous.last_recovery_notified_at

    if (wasDown) {
      channels = await sendOpsAlert(
        buildRecoveryPayload({ baseUrl: managed.baseUrl, recoveredAt: nowIso }),
      )
      alerted = channels.some((c) => c.ok)
      alertKind = 'recovery'
      lastRecoveryNotifiedAt = nowIso

      void logMonitorSafe({
        level: 'warn',
        type: 'server_lifecycle',
        message: 'Servidor Evolution voltou ao normal',
        summary: 'Recuperação detectada pelo monitor de saúde WhatsApp',
        context: {
          baseUrl: managed.baseUrl,
          channels: channels.map((c) => ({ channel: c.channel, ok: c.ok, skipped: c.skipped })),
        },
      })
    }

    const state: EvolutionHealthMonitorState = {
      available: true,
      last_checked_at: nowIso,
      last_status_change_at: wasDown ? nowIso : previous.last_status_change_at,
      last_alert_sent_at: previous.last_alert_sent_at,
      last_recovery_notified_at: lastRecoveryNotifiedAt,
      consecutive_failures: 0,
    }
    await saveEvolutionHealthMonitorState(state)

    return {
      skipped: false,
      available: true,
      alerted,
      alert_kind: alertKind,
      channels,
      state,
    }
  }

  const consecutiveFailures = (previous.consecutive_failures ?? 0) + 1
  const isNewOutage = previous.available !== false
  const statusChangeAt = isNewOutage ? nowIso : previous.last_status_change_at ?? nowIso
  const outageDecision = shouldSendOutageAlert(previous, nowMs)

  let lastAlertSentAt = previous.last_alert_sent_at

  if (outageDecision.send) {
    channels = await sendOpsAlert(
      buildOutagePayload({
        kind: outageDecision.kind,
        baseUrl: managed.baseUrl,
        detectedAt: statusChangeAt,
        consecutiveFailures,
      }),
    )
    alerted = channels.some((c) => c.ok)
    alertKind = outageDecision.kind
    lastAlertSentAt = nowIso

    void logMonitorSafe({
      level: outageDecision.kind === 'down' ? 'error' : 'warn',
      type: 'server_lifecycle',
      message:
        outageDecision.kind === 'down'
          ? 'Servidor Evolution offline'
          : 'Servidor Evolution ainda offline (lembrete)',
      summary: 'Queda detectada pelo monitor de saúde WhatsApp',
      context: {
        baseUrl: managed.baseUrl,
        consecutiveFailures,
        channels: channels.map((c) => ({ channel: c.channel, ok: c.ok, skipped: c.skipped })),
        configuredChannels: getOpsAlertChannelConfig(),
      },
    })
  }

  const state: EvolutionHealthMonitorState = {
    available: false,
    last_checked_at: nowIso,
    last_status_change_at: statusChangeAt,
    last_alert_sent_at: lastAlertSentAt,
    last_recovery_notified_at: previous.last_recovery_notified_at,
    consecutive_failures: consecutiveFailures,
  }
  await saveEvolutionHealthMonitorState(state)

  return {
    skipped: false,
    available: false,
    alerted,
    alert_kind: alertKind,
    channels,
    state,
  }
}
