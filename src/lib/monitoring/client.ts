import {
  isDeployMismatchClientError,
  isStaleServerActionError,
  notifyStaleDeploy,
  scheduleStaleSoftReload,
  shouldReportStaleActionFailure,
} from '@/lib/client/stale-server-action'
import { CORRELATION_HEADER } from '@/lib/monitoring/types'
import {
  SLOW_PAGE_MS,
  WEB_VITAL_CLS,
  WEB_VITAL_INP_MS,
  WEB_VITAL_LCP_MS,
  WEB_VITAL_OUTLIER_MS,
} from '@/lib/monitoring/thresholds'

const SESSION_KEY = 'klieen_monitor_session'
const INGEST_URL = '/api/monitoring/ingest'

let lastCorrelationId: string | null = null
let bootstrapped = false

export function getMonitoringSessionId(): string {
  if (typeof window === 'undefined') return 'server'
  try {
    let id = sessionStorage.getItem(SESSION_KEY)
    if (!id) {
      id = crypto.randomUUID()
      sessionStorage.setItem(SESSION_KEY, id)
    }
    return id
  } catch {
    return 'unknown'
  }
}

export function setLastCorrelationId(id: string | null): void {
  lastCorrelationId = id
}

export function captureCorrelationFromResponse(response: Response): void {
  const id = response.headers.get(CORRELATION_HEADER)
  if (id) lastCorrelationId = id
}

function deviceInfo() {
  if (typeof window === 'undefined') return {}
  const conn = (navigator as Navigator & { connection?: { effectiveType?: string } }).connection
  return {
    userAgent: navigator.userAgent,
    screenSize: `${window.screen.width}x${window.screen.height}`,
    connectionType: conn?.effectiveType ?? null,
    path: window.location.pathname + window.location.search,
  }
}

type ClientLogPayload = {
  level: 'info' | 'warn' | 'error' | 'fatal'
  type: 'client_error' | 'action_failure' | 'slow_request' | 'web_vital' | 'page_load'
  message: string
  stack?: string | null
  correlationId?: string | null
  durationMs?: number | null
  context?: Record<string, unknown>
}

const recentLogs = new Map<string, number>()
const DEDUP_WINDOW_MS = 30_000

function isNetworkNoise(message: string): boolean {
  const m = message.toLowerCase()
  return (
    m.includes('failed to fetch') ||
    m.includes('networkerror') ||
    m.includes('network error') ||
    m.includes('load failed') ||
    m.includes('err_network_changed') ||
    m.includes('err_name_not_resolved') ||
    m.includes('err_internet_disconnected') ||
    m.includes('the internet connection appears to be offline')
  )
}

function isDuplicate(message: string): boolean {
  const key = message.slice(0, 200)
  const now = Date.now()
  const last = recentLogs.get(key)
  if (last != null && now - last < DEDUP_WINDOW_MS) return true
  recentLogs.set(key, now)
  if (recentLogs.size > 200) {
    for (const [k, ts] of recentLogs) {
      if (now - ts > DEDUP_WINDOW_MS) recentLogs.delete(k)
    }
  }
  return false
}

function sendIngest(payload: ClientLogPayload): void {
  if (typeof window === 'undefined') return

  const message = payload.message.slice(0, 1000)
  if (payload.type === 'client_error' && isNetworkNoise(message)) return
  if (isDuplicate(`${payload.type}:${message}`)) return

  const body = JSON.stringify({
    ...payload,
    sessionId: getMonitoringSessionId(),
    correlationId: payload.correlationId ?? lastCorrelationId,
    ...deviceInfo(),
  })

  try {
    if (navigator.sendBeacon) {
      const blob = new Blob([body], { type: 'application/json' })
      navigator.sendBeacon(INGEST_URL, blob)
      return
    }
  } catch {
    // fallback fetch
  }

  fetch(INGEST_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body,
    keepalive: true,
  }).catch(() => {})
}

export function reportClientLog(payload: ClientLogPayload): void {
  sendIngest(payload)
}

function reportWebVital(metric: string, value: number, threshold: number): void {
  if (value < threshold) return
  // Aba em background / sessão longa — não poluir monitoring com LCP/INP de horas.
  if (value >= WEB_VITAL_OUTLIER_MS) return
  const visibilityState =
    typeof document !== 'undefined' ? document.visibilityState : null
  sendIngest({
    level: value >= threshold * 1.5 ? 'warn' : 'info',
    type: 'web_vital',
    message: `${metric} lento: ${Math.round(value)}ms`,
    durationMs: Math.round(value),
    context: { metric, value, threshold, visibilityState },
  })
}

function reportNavigationTiming(): void {
  const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
  if (!nav) return

  const ttfb = nav.responseStart - nav.requestStart
  const domReady = nav.domContentLoadedEventEnd - nav.startTime
  const load = nav.loadEventEnd - nav.startTime

  if (ttfb >= SLOW_PAGE_MS) {
    sendIngest({
      level: 'warn',
      type: 'page_load',
      message: `TTFB lento: ${Math.round(ttfb)}ms`,
      durationMs: Math.round(ttfb),
      context: { metric: 'TTFB', domReadyMs: Math.round(domReady), loadMs: Math.round(load) },
    })
  }
}

function initWebVitalsObservers(): void {
  if (typeof PerformanceObserver === 'undefined') return

  try {
    const lcpObserver = new PerformanceObserver((list) => {
      const entries = list.getEntries()
      const last = entries[entries.length - 1] as PerformanceEntry & { startTime?: number }
      if (last?.startTime != null) {
        reportWebVital('LCP', last.startTime, WEB_VITAL_LCP_MS)
      }
    })
    lcpObserver.observe({ type: 'largest-contentful-paint', buffered: true })
  } catch {
    // unsupported
  }

  try {
    const inpObserver = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        const e = entry as PerformanceEventTiming
        const duration = e.duration ?? 0
        if (duration > 0) reportWebVital('INP', duration, WEB_VITAL_INP_MS)
      }
    })
    inpObserver.observe({ type: 'event', buffered: true } as PerformanceObserverInit)
  } catch {
    // unsupported
  }

  try {
    let clsValue = 0
    const clsObserver = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        const e = entry as LayoutShift
        if (!e.hadRecentInput) clsValue += e.value
      }
      if (clsValue >= WEB_VITAL_CLS) {
        sendIngest({
          level: 'warn',
          type: 'web_vital',
          message: `CLS alto: ${clsValue.toFixed(3)}`,
          context: {
            metric: 'CLS',
            value: clsValue,
            threshold: WEB_VITAL_CLS,
            visibilityState: document.visibilityState,
          },
        })
      }
    })
    clsObserver.observe({ type: 'layout-shift', buffered: true })
  } catch {
    // unsupported
  }
}

export function reportBoundaryError(error: unknown, path?: string): void {
  const message =
    error instanceof Error
      ? error.message
      : typeof error === 'object' && error && 'digest' in error
        ? `Erro na interface (${String((error as { digest?: string }).digest ?? 'desconhecido')})`
        : 'Erro na interface'

  const stack = error instanceof Error ? error.stack : null

  reportClientLog({
    level: 'error',
    type: 'client_error',
    message: message.slice(0, 1000),
    stack,
    context: {
      event: 'error_boundary',
      path: path ?? (typeof window !== 'undefined' ? window.location.pathname : undefined),
    },
  })
}

export function initMonitoringClient(): void {
  if (typeof window === 'undefined' || bootstrapped) return
  bootstrapped = true

  window.addEventListener('error', (event) => {
    const message = event.message || 'Erro JavaScript'
    if (isDeployMismatchClientError(message) || isDeployMismatchClientError(event.error)) {
      notifyStaleDeploy('deploy_mismatch')
      if (shouldReportStaleActionFailure()) {
        reportClientLog({
          level: 'warn',
          type: 'action_failure',
          message: `Bundle desatualizado pós-deploy: ${message}`.slice(0, 1000),
          stack: event.error instanceof Error ? event.error.stack : null,
          context: {
            event: 'window_onerror',
            hint: 'recarregar_pagina_apos_deploy',
            filename: event.filename,
            lineno: event.lineno,
            colno: event.colno,
          },
        })
      }
      scheduleStaleSoftReload(1200)
      return
    }

    reportClientLog({
      level: 'error',
      type: 'client_error',
      message: message.slice(0, 1000),
      stack: event.error instanceof Error ? event.error.stack : null,
      context: {
        event: 'window_onerror',
        filename: event.filename,
        lineno: event.lineno,
        colno: event.colno,
      },
    })
  })

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason
    const message = reason instanceof Error ? reason.message : String(reason)

    if (isStaleServerActionError(reason) || isDeployMismatchClientError(reason)) {
      notifyStaleDeploy(
        isStaleServerActionError(reason) ? 'server_action' : 'deploy_mismatch',
      )
      if (shouldReportStaleActionFailure()) {
        reportClientLog({
          level: 'warn',
          type: 'action_failure',
          message:
            (isStaleServerActionError(reason)
              ? 'Server Action desatualizada (provável deploy com aba aberta): '
              : 'Bundle desatualizado pós-deploy: ') + message.slice(0, 800),
          stack: reason instanceof Error ? reason.stack : null,
          context: {
            event: 'unhandledrejection',
            hint: 'recarregar_pagina_apos_deploy',
          },
        })
      }
      scheduleStaleSoftReload(1500)
      return
    }

    if (isNetworkNoise(message)) return

    reportClientLog({
      level: 'error',
      type: 'client_error',
      message: `Unhandled rejection: ${message}`.slice(0, 1000),
      stack: reason instanceof Error ? reason.stack : null,
      context: { event: 'unhandledrejection' },
    })
  })

  const originalFetch = window.fetch.bind(window)
  window.fetch = async (input, init) => {
    const response = await originalFetch(input, init)
    captureCorrelationFromResponse(response)
    return response
  }

  initWebVitalsObservers()

  if (document.readyState === 'complete') {
    reportNavigationTiming()
  } else {
    window.addEventListener('load', reportNavigationTiming, { once: true })
  }
}

interface LayoutShift extends PerformanceEntry {
  value: number
  hadRecentInput: boolean
}
