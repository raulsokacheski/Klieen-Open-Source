import Link from 'next/link'
import { redirect } from 'next/navigation'
import { Activity, AlertTriangle, Gauge, MonitorSmartphone, ServerCrash } from 'lucide-react'

import { ClearMonitoringLogsButton } from '@/app/(admin)/admin/monitoramento/ClearMonitoringLogsButton'
import { MonitoringLogRow } from '@/app/(admin)/admin/monitoramento/MonitoringLogRow'
import { AdminLogExportButton } from '@/components/admin/AdminLogExportButton'
import { AdminLogAiAnalysisButton } from '@/components/admin/AdminLogAiAnalysisButton'
import { getAdminMonitoringLogs } from '@/lib/actions/monitoring'
import { getAdminUser } from '@/lib/admin-auth'
import {
  MONITORING_LEVEL_LABELS,
  MONITORING_TYPE_LABELS,
  type MonitoringLevel,
  type MonitoringType,
} from '@/lib/monitoring/types'
import { createClient } from '@/lib/db-client/server'

interface Props {
  searchParams: Promise<{
    page?: string
    period?: string
    level?: string
    type?: string
    q?: string
    correlationId?: string
    sessionId?: string
    slow?: string
  }>
}

export const metadata = { title: 'Monitoramento técnico' }

const PERIODS = [
  { value: 'today', label: 'Hoje' },
  { value: '24h', label: 'Últimas 24h' },
  { value: '7d', label: 'Últimos 7 dias' },
] as const

function buildPageQuery(
  current: Record<string, string | undefined>,
  patch: Record<string, string | undefined>,
): string {
  const params = new URLSearchParams()
  const merged = { ...current, ...patch }
  for (const [key, value] of Object.entries(merged)) {
    if (value) params.set(key, value)
  }
  return `?${params.toString()}`
}

function SummaryCard({
  label,
  value,
  accent,
  icon,
}: {
  label: string
  value: number
  accent: string
  icon: React.ReactNode
}) {
  return (
    <div className="rounded-2xl border border-outline-variant/30 bg-surface-container-low p-4 shadow-sm">
      <div className="flex items-center gap-3">
        <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${accent}`}>
          {icon}
        </span>
        <div>
          <p className="text-lg font-bold tabular-nums text-on-surface">
            {value.toLocaleString('pt-BR')}
          </p>
          <p className="text-xs text-on-surface-variant">{label}</p>
        </div>
      </div>
    </div>
  )
}

export default async function AdminMonitoramentoPage({ searchParams }: Props) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const admin = await getAdminUser(user.id)
  if (!admin) redirect('/p/dashboard')

  const params = await searchParams
  const page = Math.max(1, Number(params.page ?? 1))
  const period = params.period ?? 'today'
  const level = params.level ?? ''
  const type = params.type ?? ''
  const q = params.q ?? ''
  const correlationId = params.correlationId ?? ''
  const sessionId = params.sessionId ?? ''
  const slowOnly = params.slow === '1'

  const filterParams = { period, level, type, q, correlationId, sessionId, slow: slowOnly ? '1' : '' }

  const { entries, total, digest, errorsToday } = await getAdminMonitoringLogs({
    page,
    period,
    level,
    type,
    q,
    correlationId,
    sessionId,
    slowOnly,
  })

  const totalPages = Math.max(1, Math.ceil(total / 50))
  const isFullAccess = admin.role === 'full_access'

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-center gap-3">
          <Activity className="h-6 w-6 text-outline" />
          <div>
            <h1 className="text-xl font-bold text-on-surface">Monitoramento técnico</h1>
            <p className="text-xs text-outline">
              Erros, lentidão e Web Vitals —{' '}
              {total.toLocaleString('pt-BR')} evento{total !== 1 ? 's' : ''} no período
            </p>
          </div>
        </div>
        {isFullAccess ? (
          <div className="flex flex-col items-end gap-2 sm:flex-row sm:items-center">
            <AdminLogAiAnalysisButton domain="monitoring" filterParams={filterParams} />
            <AdminLogExportButton
              exportPath="/api/admin/monitoring/export"
              filterParams={filterParams}
            />
            <ClearMonitoringLogsButton />
          </div>
        ) : null}
      </div>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <SummaryCard
          label="Erros/fatais hoje"
          value={errorsToday}
          accent="bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300"
          icon={<AlertTriangle className="h-5 w-5" />}
        />
        <SummaryCard
          label="Eventos lentos (período)"
          value={digest.slowEvents}
          accent="bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-200"
          icon={<Gauge className="h-5 w-5" />}
        />
        <SummaryCard
          label="Erros no cliente (período)"
          value={digest.clientErrors}
          accent="bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300"
          icon={<MonitorSmartphone className="h-5 w-5" />}
        />
        <SummaryCard
          label="Erros no servidor (período)"
          value={digest.serverErrors}
          accent="bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300"
          icon={<ServerCrash className="h-5 w-5" />}
        />
        <SummaryCard
          label="Total no período"
          value={digest.total}
          accent="bg-primary/10 text-primary"
          icon={<Activity className="h-5 w-5" />}
        />
      </section>

      {(digest.topPaths.length > 0 ||
        digest.topMessages.length > 0 ||
        digest.topSlowPaths.length > 0 ||
        digest.authBreakdown.total > 0) && (
        <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-4">
          {digest.topPaths.length > 0 ? (
            <div className="rounded-2xl border border-outline-variant/30 bg-surface-container-low p-4">
              <h2 className="text-sm font-bold text-on-surface">Rotas com mais eventos</h2>
              <ul className="mt-3 space-y-2 text-xs text-on-surface-variant">
                {digest.topPaths.map(({ path, count }) => (
                  <li key={path} className="flex items-center justify-between gap-3">
                    <span className="truncate font-mono">{path}</span>
                    <span className="shrink-0 tabular-nums font-semibold text-on-surface">{count}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {digest.topMessages.length > 0 ? (
            <div className="rounded-2xl border border-outline-variant/30 bg-surface-container-low p-4">
              <h2 className="text-sm font-bold text-on-surface">Mensagens mais frequentes</h2>
              <ul className="mt-3 space-y-2 text-xs text-on-surface-variant">
                {digest.topMessages.map(({ message, count }) => (
                  <li key={message} className="flex items-start justify-between gap-3">
                    <span className="line-clamp-2">{message}</span>
                    <span className="shrink-0 tabular-nums font-semibold text-on-surface">{count}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {digest.topSlowPaths.length > 0 ? (
            <div className="rounded-2xl border border-outline-variant/30 bg-surface-container-low p-4">
              <h2 className="text-sm font-bold text-on-surface">Rotas mais lentas (p95)</h2>
              <ul className="mt-3 space-y-2 text-xs text-on-surface-variant">
                {digest.topSlowPaths.map(({ path, count, p95Ms }) => (
                  <li key={path} className="flex items-center justify-between gap-3">
                    <span className="truncate font-mono">{path}</span>
                    <span className="shrink-0 tabular-nums font-semibold text-on-surface">
                      {p95Ms}ms · {count}×
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {digest.authBreakdown.total > 0 ? (
            <div className="rounded-2xl border border-outline-variant/30 bg-surface-container-low p-4">
              <h2 className="text-sm font-bold text-on-surface">Auth no middleware</h2>
              <p className="mt-1 text-[11px] text-on-surface-variant">
                {digest.authBreakdown.total.toLocaleString('pt-BR')} slow middleware ·{' '}
                {digest.authBreakdown.serverActionCount.toLocaleString('pt-BR')} Server Action
              </p>
              <ul className="mt-3 space-y-2 text-xs text-on-surface-variant">
                {digest.authBreakdown.bySource.map(({ source, count }) => (
                  <li key={source} className="flex items-center justify-between gap-3">
                    <span className="font-mono">{source}</span>
                    <span className="shrink-0 tabular-nums font-semibold text-on-surface">{count}</span>
                  </li>
                ))}
              </ul>
              {(digest.authBreakdown.authMsP50 != null || digest.authBreakdown.authMsP95 != null) && (
                <p className="mt-3 text-xs tabular-nums text-on-surface">
                  authMs p50{' '}
                  <span className="font-semibold">
                    {digest.authBreakdown.authMsP50 != null
                      ? `${digest.authBreakdown.authMsP50}ms`
                      : '—'}
                  </span>
                  {' · '}
                  p95{' '}
                  <span className="font-semibold">
                    {digest.authBreakdown.authMsP95 != null
                      ? `${digest.authBreakdown.authMsP95}ms`
                      : '—'}
                  </span>
                </p>
              )}
            </div>
          ) : null}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <Link
          href={buildPageQuery(filterParams, { slow: '1', type: '', page: '' })}
          className={`cursor-pointer rounded-xl px-3 py-2 text-xs font-semibold ${
            slowOnly
              ? 'bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-100'
              : 'bg-surface-container text-on-surface-variant hover:bg-surface-container-highest/50'
          }`}
        >
          Lentidão
        </Link>
      </div>

      <form
        method="get"
        className="grid gap-3 rounded-2xl border border-outline-variant/30 bg-surface-container-low p-4 sm:grid-cols-2 lg:grid-cols-5"
      >
        <label className="space-y-1 text-xs">
          <span className="font-semibold text-on-surface-variant">Período</span>
          <select
            name="period"
            defaultValue={period}
            className="w-full rounded-xl border border-outline-variant/40 bg-surface px-3 py-2.5 text-sm"
          >
            {PERIODS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1 text-xs">
          <span className="font-semibold text-on-surface-variant">Severidade</span>
          <select
            name="level"
            defaultValue={level}
            className="w-full rounded-xl border border-outline-variant/40 bg-surface px-3 py-2.5 text-sm"
          >
            <option value="">Todas</option>
            {(Object.entries(MONITORING_LEVEL_LABELS) as [MonitoringLevel, string][]).map(
              ([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ),
            )}
          </select>
        </label>
        <label className="space-y-1 text-xs">
          <span className="font-semibold text-on-surface-variant">Tipo</span>
          <select
            name="type"
            defaultValue={type}
            className="w-full rounded-xl border border-outline-variant/40 bg-surface px-3 py-2.5 text-sm"
          >
            <option value="">Todos</option>
            {(Object.entries(MONITORING_TYPE_LABELS) as [MonitoringType, string][]).map(
              ([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ),
            )}
          </select>
        </label>
        <label className="space-y-1 text-xs sm:col-span-2 lg:col-span-2">
          <span className="font-semibold text-on-surface-variant">Busca</span>
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder="Mensagem, rota, e-mail, sessão…"
            className="w-full rounded-xl border border-outline-variant/40 bg-surface px-3 py-2.5 text-sm"
          />
        </label>
        {correlationId ? <input type="hidden" name="correlationId" value={correlationId} /> : null}
        {sessionId ? <input type="hidden" name="sessionId" value={sessionId} /> : null}
        {slowOnly ? <input type="hidden" name="slow" value="1" /> : null}
        <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-5">
          <button
            type="submit"
            className="cursor-pointer rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary"
          >
            Filtrar
          </button>
          {(level || type || q || correlationId || sessionId || slowOnly || period !== 'today') && (
            <Link
              href="/admin/monitoramento"
              className="cursor-pointer rounded-xl px-4 py-2.5 text-sm font-medium text-on-surface-variant hover:text-primary"
            >
              Limpar filtros
            </Link>
          )}
        </div>
      </form>

      {(correlationId || sessionId) && (
        <p className="rounded-xl border border-primary/20 bg-primary/5 px-4 py-3 text-xs text-on-surface-variant">
          Filtro ativo:{' '}
          {correlationId ? (
            <>
              correlação <code className="font-mono text-on-surface">{correlationId}</code>
            </>
          ) : null}
          {sessionId ? (
            <>
              sessão <code className="font-mono text-on-surface">{sessionId}</code>
            </>
          ) : null}
        </p>
      )}

      <div className="overflow-hidden rounded-2xl bg-surface-container-low dark:bg-surface-container">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-outline-variant/30">
                <th className="w-8 px-4 py-3" />
                <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-widest text-outline">
                  Horário
                </th>
                <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-widest text-outline">
                  Nível
                </th>
                <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-widest text-outline">
                  Tipo
                </th>
                <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-widest text-outline">
                  Mensagem
                </th>
                <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-widest text-outline">
                  Duração
                </th>
                <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-widest text-outline">
                  Auth
                </th>
                <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-widest text-outline">
                  Status
                </th>
                <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-widest text-outline">
                  Rota
                </th>
                <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-widest text-outline">
                  Dispositivo
                </th>
                <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-widest text-outline">
                  Usuário
                </th>
              </tr>
            </thead>
            <tbody>
              {entries.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-10 text-center text-sm text-outline">
                    Nenhum evento encontrado no período.
                  </td>
                </tr>
              ) : (
                entries.map((entry) => (
                  <MonitoringLogRow key={entry.id} entry={entry} filterParams={filterParams} />
                ))
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-outline-variant/20 px-4 py-3">
            <p className="text-xs text-outline">
              Página {page} de {totalPages}
            </p>
            <div className="flex gap-2">
              {page > 1 && (
                <Link
                  href={buildPageQuery(filterParams, { page: String(page - 1) })}
                  className="cursor-pointer rounded-lg bg-surface-container px-3 py-1.5 text-xs font-medium text-on-surface-variant transition-colors hover:bg-surface-container-highest/50"
                >
                  Anterior
                </Link>
              )}
              {page < totalPages && (
                <Link
                  href={buildPageQuery(filterParams, { page: String(page + 1) })}
                  className="cursor-pointer rounded-lg bg-primary/10 px-3 py-1.5 text-xs font-medium text-primary transition-colors hover:bg-primary/20"
                >
                  Próxima
                </Link>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
