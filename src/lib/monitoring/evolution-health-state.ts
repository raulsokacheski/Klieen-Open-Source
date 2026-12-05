import 'server-only'

import { createAdminClient } from '@/lib/db-client/admin'

export const EVOLUTION_HEALTH_SETTINGS_KEY = 'evolution_health_monitor'

/** Intervalo mínimo entre alertas de indisponibilidade (3 horas). */
export const EVOLUTION_HEALTH_ALERT_COOLDOWN_MS = 3 * 60 * 60 * 1000

export type EvolutionHealthMonitorState = {
  /** Último estado conhecido do ping ao servidor Evolution. */
  available: boolean | null
  last_checked_at: string | null
  /** Quando o servidor passou de online → offline (ou vice-versa). */
  last_status_change_at: string | null
  /** Último alerta de queda ou lembrete enviado. */
  last_alert_sent_at: string | null
  /** Última notificação de recuperação. */
  last_recovery_notified_at: string | null
  consecutive_failures: number
}

export const EMPTY_EVOLUTION_HEALTH_STATE: EvolutionHealthMonitorState = {
  available: null,
  last_checked_at: null,
  last_status_change_at: null,
  last_alert_sent_at: null,
  last_recovery_notified_at: null,
  consecutive_failures: 0,
}

function normalizeState(raw: unknown): EvolutionHealthMonitorState {
  if (!raw || typeof raw !== 'object') return { ...EMPTY_EVOLUTION_HEALTH_STATE }

  const o = raw as Record<string, unknown>
  return {
    available: typeof o.available === 'boolean' ? o.available : null,
    last_checked_at: typeof o.last_checked_at === 'string' ? o.last_checked_at : null,
    last_status_change_at:
      typeof o.last_status_change_at === 'string' ? o.last_status_change_at : null,
    last_alert_sent_at: typeof o.last_alert_sent_at === 'string' ? o.last_alert_sent_at : null,
    last_recovery_notified_at:
      typeof o.last_recovery_notified_at === 'string' ? o.last_recovery_notified_at : null,
    consecutive_failures:
      typeof o.consecutive_failures === 'number' && Number.isFinite(o.consecutive_failures)
        ? Math.max(0, Math.floor(o.consecutive_failures))
        : 0,
  }
}

export async function loadEvolutionHealthMonitorState(): Promise<EvolutionHealthMonitorState> {
  const admin = createAdminClient()
  const { data, error } = await admin
    .from('platform_settings')
    .select('value')
    .eq('key', EVOLUTION_HEALTH_SETTINGS_KEY)
    .maybeSingle()

  if (error) {
    console.error('[evolution-health] falha ao ler platform_settings:', error.message)
    return { ...EMPTY_EVOLUTION_HEALTH_STATE }
  }

  return normalizeState(data?.value)
}

export async function saveEvolutionHealthMonitorState(
  state: EvolutionHealthMonitorState,
): Promise<void> {
  const admin = createAdminClient()
  const { error } = await admin.from('platform_settings').upsert(
    {
      key: EVOLUTION_HEALTH_SETTINGS_KEY,
      value: state,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'key' },
  )

  if (error) {
    console.error('[evolution-health] falha ao salvar platform_settings:', error.message)
  }
}
