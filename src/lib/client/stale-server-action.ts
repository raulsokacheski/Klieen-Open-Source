/** Erro típico quando o cliente ainda referencia Server Actions de um build anterior. */
export function isStaleServerActionError(reason: unknown): boolean {
  const message =
    reason instanceof Error
      ? reason.message
      : typeof reason === 'string'
        ? reason
        : String(reason ?? '')
  return (
    message.includes('UnrecognizedActionError') ||
    message.includes('was not found on the server') ||
    message.includes('Failed to find Server Action')
  )
}

/**
 * Erros de cliente típicos quando a aba ficou com bundle antigo após deploy
 * (hooks mismatch #310, chunks, Server Actions).
 */
export function isDeployMismatchClientError(reason: unknown): boolean {
  const message =
    reason instanceof Error
      ? reason.message
      : typeof reason === 'string'
        ? reason
        : String(reason ?? '')
  const m = message.toLowerCase()
  return (
    isStaleServerActionError(reason) ||
    m.includes('minified react error #310') ||
    m.includes('rendered more hooks than during the previous render') ||
    m.includes('chunkloaderror') ||
    m.includes('loading chunk') ||
    m.includes('failed to load chunk') ||
    m.includes('error loading dynamically imported module')
  )
}

export const STALE_DEPLOY_EVENT = 'klieen:stale-deploy'

export type StaleDeployReason = 'server_action' | 'new_version' | 'deploy_mismatch'

const STALE_RELOAD_FLAG = 'klieen:stale-reload-at'
const STALE_LOG_FLAG = 'klieen:stale-action-logged-at'
/** Evita loop de reload; permite novo reload após outro deploy na mesma aba. */
const RELOAD_COOLDOWN_MS = 5 * 60 * 1000
const LOG_COOLDOWN_MS = 5 * 60 * 1000

export function notifyStaleDeploy(reason: StaleDeployReason = 'server_action'): void {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent(STALE_DEPLOY_EVENT, { detail: { reason } }))
}

function readTimestampFlag(key: string): number | null {
  try {
    const raw = sessionStorage.getItem(key)
    if (!raw) return null
    const n = Number(raw)
    return Number.isFinite(n) ? n : null
  } catch {
    return null
  }
}

function writeTimestampFlag(key: string): void {
  try {
    sessionStorage.setItem(key, String(Date.now()))
  } catch {
    // ignore
  }
}

/** No máximo um log de action_failure stale por janela (por aba). */
export function shouldReportStaleActionFailure(): boolean {
  if (typeof window === 'undefined') return false
  const prev = readTimestampFlag(STALE_LOG_FLAG)
  if (prev != null && Date.now() - prev < LOG_COOLDOWN_MS) return false
  writeTimestampFlag(STALE_LOG_FLAG)
  return true
}

/**
 * Soft-reload único por janela curta.
 * Timestamp (não boolean) permite novo reload após outro deploy na mesma sessão.
 */
export function scheduleStaleSoftReload(delayMs = 1500): void {
  if (typeof window === 'undefined') return
  const prev = readTimestampFlag(STALE_RELOAD_FLAG)
  if (prev != null && Date.now() - prev < RELOAD_COOLDOWN_MS) return
  writeTimestampFlag(STALE_RELOAD_FLAG)
  window.setTimeout(() => {
    window.location.reload()
  }, delayMs)
}
