'use client'

import { useState } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'

import {
  MONITORING_LEVEL_LABELS,
  MONITORING_TYPE_LABELS,
  type MonitoringLogEntry,
} from '@/lib/monitoring/types'
import { SLOW_QUERY_MS, SLOW_REQUEST_MS } from '@/lib/monitoring/thresholds'
import {
  formatMiddlewareAuthLabel,
  readMiddlewareAuthContext,
} from '@/lib/monitoring/middleware-auth-context'

function levelClass(level: MonitoringLogEntry['level']): string {
  switch (level) {
    case 'fatal':
      return 'bg-red-200 text-red-900 dark:bg-red-900/40 dark:text-red-200'
    case 'error':
      return 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300'
    case 'warn':
      return 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300'
    case 'info':
      return 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300'
    default:
      return 'bg-surface-container text-on-surface-variant'
  }
}

function formatWhen(iso: string) {
  return new Date(iso).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  })
}

function buildFilterHref(
  base: Record<string, string | undefined>,
  key: string,
  value: string,
): string {
  const params = new URLSearchParams()
  for (const [k, v] of Object.entries(base)) {
    if (v) params.set(k, v)
  }
  params.set(key, value)
  params.delete('page')
  return `?${params.toString()}`
}

function durationClass(ms: number | null, type: MonitoringLogEntry['type']): string {
  if (ms == null) return 'text-on-surface-variant'
  const threshold =
    type === 'slow_query' ? SLOW_QUERY_MS : SLOW_REQUEST_MS
  if (ms >= threshold * 2) return 'font-bold text-red-600 dark:text-red-400'
  if (ms >= threshold) return 'font-semibold text-amber-700 dark:text-amber-300'
  return 'text-on-surface-variant'
}

function chipClass(kind: 'ok' | 'warn' | 'info' | 'muted'): string {
  switch (kind) {
    case 'ok':
      return 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-200'
    case 'warn':
      return 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-100'
    case 'info':
      return 'bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-200'
    default:
      return 'bg-surface-container text-on-surface-variant'
  }
}

type Props = {
  entry: MonitoringLogEntry
  filterParams: Record<string, string | undefined>
}

export function MonitoringLogRow({ entry, filterParams }: Props) {
  const [open, setOpen] = useState(false)
  const auth = readMiddlewareAuthContext(entry.context)
  const authLabel = formatMiddlewareAuthLabel(auth)

  return (
    <>
      <tr className="border-b border-outline-variant/15 hover:bg-surface-container-highest/30 transition-colors">
        <td className="px-4 py-3">
          <button
            type="button"
            onClick={() => setOpen((v) => !v)}
            className="inline-flex cursor-pointer items-center gap-1 text-on-surface-variant"
            aria-expanded={open}
          >
            {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
          </button>
        </td>
        <td className="px-4 py-3 whitespace-nowrap text-xs text-on-surface-variant">
          {formatWhen(entry.created_at)}
        </td>
        <td className="px-4 py-3">
          <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${levelClass(entry.level)}`}>
            {MONITORING_LEVEL_LABELS[entry.level]}
          </span>
        </td>
        <td className="px-4 py-3 text-xs text-on-surface-variant">
          {MONITORING_TYPE_LABELS[entry.type]}
        </td>
        <td className="px-4 py-3 text-sm text-on-surface max-w-[280px]">
          <p className="truncate" title={entry.message}>
            {entry.message}
          </p>
        </td>
        <td className={`px-4 py-3 text-xs tabular-nums whitespace-nowrap ${durationClass(entry.duration_ms, entry.type)}`}>
          {entry.duration_ms != null ? `${entry.duration_ms}ms` : '—'}
        </td>
        <td className="px-4 py-3 text-xs tabular-nums whitespace-nowrap text-on-surface-variant">
          {authLabel ? (
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                auth?.authSource === 'claims'
                  ? chipClass('ok')
                  : auth?.authSource === 'getUser'
                    ? chipClass('warn')
                    : chipClass('muted')
              }`}
              title="Fonte de auth no middleware (proxy)"
            >
              {authLabel}
            </span>
          ) : (
            '—'
          )}
        </td>
        <td className="px-4 py-3 text-xs tabular-nums whitespace-nowrap text-on-surface-variant">
          {entry.status_code != null ? entry.status_code : '—'}
        </td>
        <td className="px-4 py-3 text-xs text-on-surface-variant max-w-[160px]">
          <p className="truncate font-mono" title={entry.path ?? undefined}>
            {entry.path ?? '—'}
          </p>
        </td>
        <td className="px-4 py-3 text-xs text-on-surface-variant">
          {entry.device_type ?? '—'}
        </td>
        <td className="px-4 py-3 text-xs text-on-surface-variant max-w-[140px]">
          <p className="truncate" title={entry.actor_email ?? undefined}>
            {entry.actor_email ?? '—'}
          </p>
        </td>
      </tr>
      {open ? (
        <tr className="border-b border-outline-variant/15 bg-surface-container-low/60">
          <td colSpan={11} className="px-4 py-4">
            <div className="space-y-3 text-xs text-on-surface-variant">
              {auth ? (
                <div className="flex flex-wrap gap-2">
                  {auth.authSource ? (
                    <span
                      className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                        auth.authSource === 'claims' ? chipClass('ok') : chipClass('warn')
                      }`}
                    >
                      authSource: {auth.authSource}
                    </span>
                  ) : null}
                  {auth.authMs != null ? (
                    <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${chipClass('info')}`}>
                      auth {Math.round(auth.authMs)}ms
                    </span>
                  ) : null}
                  {auth.otherMs != null ? (
                    <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${chipClass('muted')}`}>
                      other {Math.round(auth.otherMs)}ms
                    </span>
                  ) : null}
                  {auth.isServerAction ? (
                    <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${chipClass('info')}`}>
                      Server Action
                    </span>
                  ) : null}
                  {auth.skippedAuth ? (
                    <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${chipClass('ok')}`}>
                      skippedAuth
                    </span>
                  ) : null}
                  {auth.hasUser ? (
                    <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${chipClass('muted')}`}>
                      hasUser
                    </span>
                  ) : null}
                </div>
              ) : null}
              {entry.status_code != null ? (
                <p>
                  <span className="font-semibold text-on-surface">HTTP status:</span>{' '}
                  {entry.status_code}
                </p>
              ) : null}
              {entry.stack ? (
                <div>
                  <p className="mb-1 font-semibold text-on-surface">Stack trace</p>
                  <pre className="max-h-48 overflow-auto rounded-xl bg-surface-container p-3 font-mono text-[10px] leading-relaxed whitespace-pre-wrap break-all">
                    {entry.stack}
                  </pre>
                </div>
              ) : null}
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {entry.session_id ? (
                  <p>
                    Sessão:{' '}
                    <a
                      href={buildFilterHref(filterParams, 'sessionId', entry.session_id)}
                      className="cursor-pointer font-mono text-primary hover:underline"
                    >
                      {entry.session_id.slice(0, 8)}…
                    </a>
                  </p>
                ) : null}
                {entry.correlation_id ? (
                  <p>
                    Correlação:{' '}
                    <a
                      href={buildFilterHref(filterParams, 'correlationId', entry.correlation_id)}
                      className="cursor-pointer font-mono text-primary hover:underline"
                    >
                      {entry.correlation_id.slice(0, 8)}…
                    </a>
                  </p>
                ) : null}
                {entry.screen_size ? <p>Tela: {entry.screen_size}</p> : null}
                {entry.connection_type ? <p>Conexão: {entry.connection_type}</p> : null}
              </div>
              {entry.user_agent ? (
                <p className="break-all">
                  <span className="font-semibold text-on-surface">User-Agent:</span> {entry.user_agent}
                </p>
              ) : null}
              {entry.context && Object.keys(entry.context).length > 0 ? (
                <div>
                  <p className="mb-1 font-semibold text-on-surface">Contexto</p>
                  <pre className="max-h-40 overflow-auto rounded-xl bg-surface-container p-3 font-mono text-[10px] leading-relaxed whitespace-pre-wrap break-all">
                    {JSON.stringify(entry.context, null, 2)}
                  </pre>
                </div>
              ) : null}
            </div>
          </td>
        </tr>
      ) : null}
    </>
  )
}
