export type MonitoringLevel = 'debug' | 'info' | 'warn' | 'error' | 'fatal'

export type MonitoringType =
  | 'server_error'
  | 'client_error'
  | 'db_error'
  | 'slow_request'
  | 'slow_query'
  | 'action_failure'
  | 'server_lifecycle'
  | 'unhandled_rejection'
  | 'request'
  | 'web_vital'
  | 'page_load'

export const MONITORING_LEVEL_LABELS: Record<MonitoringLevel, string> = {
  debug: 'Debug',
  info: 'Info',
  warn: 'Aviso',
  error: 'Erro',
  fatal: 'Fatal',
}

export const MONITORING_TYPE_LABELS: Record<MonitoringType, string> = {
  server_error: 'Erro servidor',
  client_error: 'Erro cliente',
  db_error: 'Erro banco',
  slow_request: 'Request lenta',
  slow_query: 'Query lenta',
  action_failure: 'Falha de ação',
  server_lifecycle: 'Lifecycle servidor',
  unhandled_rejection: 'Promise rejeitada',
  request: 'Request HTTP',
  web_vital: 'Web Vital',
  page_load: 'Carregamento de página',
}

export const CORRELATION_HEADER = 'X-Correlation-Id'

export const DEFAULT_RETENTION_DAYS = 30

export type MonitoringContext = Record<string, unknown>

export type MonitoringLogEntry = {
  id: number
  level: MonitoringLevel
  type: MonitoringType
  message: string
  summary: string | null
  stack: string | null
  correlation_id: string | null
  session_id: string | null
  user_id: string | null
  actor_email: string | null
  path: string | null
  method: string | null
  status_code: number | null
  duration_ms: number | null
  user_agent: string | null
  device_type: string | null
  screen_size: string | null
  connection_type: string | null
  context: MonitoringContext | null
  created_at: string
}

export type MonitoringDigest = {
  from: string
  to: string
  total: number
  byLevel: Record<string, number>
  byType: Record<string, number>
  clientErrors: number
  serverErrors: number
  slowEvents: number
  topPaths: { path: string; count: number }[]
  topMessages: { message: string; count: number }[]
  topSlowPaths: { path: string; count: number; p95Ms: number }[]
  /** Breakdown de auth no middleware (slow_request com context do proxy). */
  authBreakdown: {
    total: number
    bySource: { source: string; count: number }[]
    authMsP50: number | null
    authMsP95: number | null
    serverActionCount: number
  }
}

export type ClientIngestPayload = {
  level?: MonitoringLevel
  type?: MonitoringType
  message?: string
  stack?: string | null
  sessionId?: string | null
  correlationId?: string | null
  userAgent?: string | null
  screenSize?: string | null
  connectionType?: string | null
  path?: string | null
  durationMs?: number | null
  statusCode?: number | null
  context?: Record<string, unknown>
}

export const CLIENT_INGEST_TYPES = [
  'client_error',
  'action_failure',
  'slow_request',
  'web_vital',
  'page_load',
] as const

export type ClientIngestType = (typeof CLIENT_INGEST_TYPES)[number]

export function isClientIngestType(value: string): value is ClientIngestType {
  return (CLIENT_INGEST_TYPES as readonly string[]).includes(value)
}

export function isMonitoringLevel(value: string): value is MonitoringLevel {
  return ['debug', 'info', 'warn', 'error', 'fatal'].includes(value)
}

export function isMonitoringType(value: string): value is MonitoringType {
  return [
    'server_error',
    'client_error',
    'db_error',
    'slow_request',
    'slow_query',
    'action_failure',
    'server_lifecycle',
    'unhandled_rejection',
    'request',
    'web_vital',
    'page_load',
  ].includes(value)
}
