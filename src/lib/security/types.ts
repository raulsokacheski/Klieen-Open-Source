export type SecurityCategory = 'bot' | 'api'

export type SecurityReason =
  | 'wp_probe'
  | 'path_probe'
  | 'isbot'
  | 'scanner_ua'
  | 'api_call'
  | 'api_auth_fail'
  | 'api_rate_limited'
  | 'api_server_error'
  | 'rate_spike'

export type SecurityThreatLevel = 'info' | 'warn' | 'alert'

export type SecurityPosture = 'normal' | 'elevated' | 'attack'

export const SECURITY_CATEGORY_LABELS: Record<SecurityCategory, string> = {
  bot: 'Bot / Scanner',
  api: 'API',
}

export const SECURITY_REASON_LABELS: Record<SecurityReason, string> = {
  wp_probe: 'Varredura WordPress',
  path_probe: 'Path suspeito',
  isbot: 'User-Agent de bot',
  scanner_ua: 'Ferramenta de scan',
  api_call: 'Chamada API',
  api_auth_fail: 'API — falha de auth',
  api_rate_limited: 'API — rate limit',
  api_server_error: 'API — erro servidor',
  rate_spike: 'Pico de requisições (IP)',
}

export const SECURITY_THREAT_LABELS: Record<SecurityThreatLevel, string> = {
  info: 'Info',
  warn: 'Atenção',
  alert: 'Alerta',
}

export const SECURITY_POSTURE_LABELS: Record<SecurityPosture, string> = {
  normal: 'Normal',
  elevated: 'Tráfego suspeito',
  attack: 'Possível ataque',
}

export const DEFAULT_SECURITY_RETENTION_DAYS = 30
export const RATE_SPIKE_WINDOW_MS = 5 * 60 * 1000
export const RATE_SPIKE_THRESHOLD = 80

export type SecurityLogEntry = {
  id: number
  category: SecurityCategory
  reason: SecurityReason
  threat_level: SecurityThreatLevel
  ip: string | null
  path: string
  method: string
  status_code: number
  duration_ms: number
  user_agent: string | null
  correlation_id: string | null
  context: Record<string, unknown> | null
  created_at: string
}

export type SecurityDigest = {
  from: string
  to: string
  total: number
  botCount: number
  apiCount: number
  warnCount: number
  alertCount: number
  meaningfulAlertCount: number
  wpProbeCount: number
  apiAuthFailCount: number
  posture: SecurityPosture
  topIps: { ip: string; count: number; alertCount: number }[]
  topPaths: { path: string; count: number }[]
  topReasons: { reason: string; count: number }[]
  recentAlerts: SecurityLogEntry[]
}

export type SecurityLogInput = {
  category: SecurityCategory
  reason: SecurityReason
  threatLevel: SecurityThreatLevel
  ip?: string | null
  path: string
  method: string
  statusCode: number
  durationMs?: number
  userAgent?: string | null
  correlationId?: string | null
  context?: Record<string, unknown>
}
