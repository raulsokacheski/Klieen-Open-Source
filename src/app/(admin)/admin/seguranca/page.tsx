import Link from 'next/link'
import { redirect } from 'next/navigation'
import {
  AlertTriangle,
  Bot,
  Globe,
  Shield,
  ShieldAlert,
  ShieldCheck,
} from 'lucide-react'

import { ClearSecurityLogsButton } from '@/app/(admin)/admin/seguranca/ClearSecurityLogsButton'
import { AdminLogExportButton } from '@/components/admin/AdminLogExportButton'
import { AdminLogAiAnalysisButton } from '@/components/admin/AdminLogAiAnalysisButton'
import { getAdminSecurityLogs } from '@/lib/actions/security'
import { getAdminUser } from '@/lib/admin-auth'
import {
  SECURITY_CATEGORY_LABELS,
  SECURITY_POSTURE_LABELS,
  SECURITY_REASON_LABELS,
  SECURITY_THREAT_LABELS,
  type SecurityCategory,
  type SecurityPosture,
  type SecurityReason,
  type SecurityThreatLevel,
} from '@/lib/security/types'
import { createClient } from '@/lib/db-client/server'

interface Props {
  searchParams: Promise<{
    page?: string
    period?: string
    category?: string
    threatLevel?: string
    reason?: string
    ip?: string
    q?: string
  }>
}

export const metadata = { title: 'Segurança — tráfego' }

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

function postureClass(posture: SecurityPosture): string {
  switch (posture) {
    case 'attack':
      return 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300'
    case 'elevated':
      return 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300'
    default:
      return 'bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300'
  }
}

function threatClass(level: SecurityThreatLevel): string {
  switch (level) {
    case 'alert':
      return 'bg-red-200 text-red-900 dark:bg-red-900/40 dark:text-red-200'
    case 'warn':
      return 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300'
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

export default async function AdminSegurancaPage({ searchParams }: Props) {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const admin = await getAdminUser(user.id)
  if (!admin || admin.role !== 'full_access') redirect('/admin/dashboard')

  const params = await searchParams
  const page = Math.max(1, Number(params.page ?? 1))
  const period = params.period ?? 'today'
  const category = params.category ?? ''
  const threatLevel = params.threatLevel ?? ''
  const reason = params.reason ?? ''
  const ip = params.ip ?? ''
  const q = params.q ?? ''

  const filterParams = { period, category, threatLevel, reason, ip, q }

  const { entries, total, digest } = await getAdminSecurityLogs({
    page,
    period,
    category,
    threatLevel,
    reason,
    ip,
    q,
  })

  const totalPages = Math.max(1, Math.ceil(total / 50))

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-center gap-3">
          <Shield className="h-6 w-6 text-outline" />
          <div>
            <h1 className="text-xl font-bold text-on-surface">Segurança — tráfego</h1>
            <p className="text-xs text-outline">
              Bots, varreduras, abuso de API e IPs suspeitos —{' '}
              {total.toLocaleString('pt-BR')} evento{total !== 1 ? 's' : ''} no período
            </p>
          </div>
        </div>
        <div className="flex flex-col items-end gap-2 sm:flex-row sm:items-center">
          <AdminLogAiAnalysisButton domain="security" filterParams={filterParams} />
          <AdminLogExportButton
            exportPath="/api/admin/security/export"
            filterParams={filterParams}
          />
          <ClearSecurityLogsButton />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-outline-variant/30 bg-surface-container-low px-4 py-3">
        <span className="text-xs font-semibold text-on-surface-variant">Postura do período:</span>
        <span
          className={`rounded-full px-3 py-1 text-xs font-bold uppercase tracking-wide ${postureClass(digest.posture)}`}
        >
          {SECURITY_POSTURE_LABELS[digest.posture]}
        </span>
        {digest.posture !== 'normal' ? (
          <span className="text-xs text-on-surface-variant">
            {digest.meaningfulAlertCount} alerta(s) relevante(s) · {digest.warnCount} aviso(s)
          </span>
        ) : (
          <span className="flex items-center gap-1 text-xs text-green-700 dark:text-green-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            Sem sinais críticos no período
          </span>
        )}
      </div>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard
          label="Bots / scanners"
          value={digest.botCount}
          accent="bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300"
          icon={<Bot className="h-5 w-5" />}
        />
        <SummaryCard
          label="Eventos de API"
          value={digest.apiCount}
          accent="bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300"
          icon={<Globe className="h-5 w-5" />}
        />
        <SummaryCard
          label="Falhas de auth (API)"
          value={digest.apiAuthFailCount}
          accent="bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300"
          icon={<ShieldAlert className="h-5 w-5" />}
        />
        <SummaryCard
          label="Varreduras WordPress"
          value={digest.wpProbeCount}
          accent="bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300"
          icon={<AlertTriangle className="h-5 w-5" />}
        />
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        {digest.topIps.length > 0 ? (
          <div className="rounded-2xl border border-outline-variant/30 bg-surface-container-low p-4">
            <h2 className="text-sm font-bold text-on-surface">Top IPs suspeitos</h2>
            <ul className="mt-3 space-y-2 text-xs text-on-surface-variant">
              {digest.topIps.map(({ ip: ipAddr, count, alertCount }) => (
                <li key={ipAddr} className="flex items-center justify-between gap-3">
                  <Link
                    href={buildPageQuery(filterParams, { ip: ipAddr, page: '1' })}
                    className="cursor-pointer truncate font-mono text-primary hover:underline"
                  >
                    {ipAddr}
                  </Link>
                  <span className="shrink-0 tabular-nums">
                    {count} req
                    {alertCount > 0 ? (
                      <span className="ml-1 font-semibold text-error">· {alertCount} alerta(s)</span>
                    ) : null}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        {digest.topPaths.length > 0 ? (
          <div className="rounded-2xl border border-outline-variant/30 bg-surface-container-low p-4">
            <h2 className="text-sm font-bold text-on-surface">Paths mais atacados</h2>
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
      </div>

      <form
        method="get"
        className="grid gap-3 rounded-2xl border border-outline-variant/30 bg-surface-container-low p-4 sm:grid-cols-2 lg:grid-cols-6"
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
          <span className="font-semibold text-on-surface-variant">Categoria</span>
          <select
            name="category"
            defaultValue={category}
            className="w-full rounded-xl border border-outline-variant/40 bg-surface px-3 py-2.5 text-sm"
          >
            <option value="">Todas</option>
            {(Object.entries(SECURITY_CATEGORY_LABELS) as [SecurityCategory, string][]).map(
              ([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ),
            )}
          </select>
        </label>
        <label className="space-y-1 text-xs">
          <span className="font-semibold text-on-surface-variant">Nível</span>
          <select
            name="threatLevel"
            defaultValue={threatLevel}
            className="w-full rounded-xl border border-outline-variant/40 bg-surface px-3 py-2.5 text-sm"
          >
            <option value="">Todos</option>
            {(Object.entries(SECURITY_THREAT_LABELS) as [SecurityThreatLevel, string][]).map(
              ([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ),
            )}
          </select>
        </label>
        <label className="space-y-1 text-xs">
          <span className="font-semibold text-on-surface-variant">Motivo</span>
          <select
            name="reason"
            defaultValue={reason}
            className="w-full rounded-xl border border-outline-variant/40 bg-surface px-3 py-2.5 text-sm"
          >
            <option value="">Todos</option>
            {(Object.entries(SECURITY_REASON_LABELS) as [SecurityReason, string][]).map(
              ([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ),
            )}
          </select>
        </label>
        <label className="space-y-1 text-xs">
          <span className="font-semibold text-on-surface-variant">IP</span>
          <input
            type="text"
            name="ip"
            defaultValue={ip}
            placeholder="Ex.: 203.0.113.1"
            className="w-full rounded-xl border border-outline-variant/40 bg-surface px-3 py-2.5 text-sm font-mono"
          />
        </label>
        <label className="space-y-1 text-xs">
          <span className="font-semibold text-on-surface-variant">Busca</span>
          <input
            type="search"
            name="q"
            defaultValue={q}
            placeholder="Path, UA, correlação…"
            className="w-full rounded-xl border border-outline-variant/40 bg-surface px-3 py-2.5 text-sm"
          />
        </label>
        <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-6">
          <button
            type="submit"
            className="cursor-pointer rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary"
          >
            Filtrar
          </button>
          {(category || threatLevel || reason || ip || q || period !== 'today') && (
            <Link
              href="/admin/seguranca"
              className="cursor-pointer rounded-xl px-4 py-2.5 text-sm font-medium text-on-surface-variant hover:text-primary"
            >
              Limpar filtros
            </Link>
          )}
        </div>
      </form>

      <div className="overflow-hidden rounded-2xl bg-surface-container-low dark:bg-surface-container">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-outline-variant/30">
                <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-widest text-outline">
                  Horário
                </th>
                <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-widest text-outline">
                  Cat.
                </th>
                <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-widest text-outline">
                  Motivo
                </th>
                <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-widest text-outline">
                  Nível
                </th>
                <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-widest text-outline">
                  IP
                </th>
                <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-widest text-outline">
                  Request
                </th>
                <th className="px-4 py-3 text-left text-xs font-bold uppercase tracking-widest text-outline">
                  Status
                </th>
              </tr>
            </thead>
            <tbody>
              {entries.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-outline">
                    Nenhum evento de segurança no período — tráfego normal.
                  </td>
                </tr>
              ) : (
                entries.map((entry) => (
                  <tr
                    key={entry.id}
                    className="border-b border-outline-variant/15 align-top hover:bg-surface-container-highest/30 transition-colors"
                  >
                    <td className="px-4 py-3 whitespace-nowrap text-xs text-on-surface-variant">
                      {formatWhen(entry.created_at)}
                    </td>
                    <td className="px-4 py-3 text-xs text-on-surface-variant">
                      {SECURITY_CATEGORY_LABELS[entry.category]}
                    </td>
                    <td className="px-4 py-3 text-xs text-on-surface">
                      {SECURITY_REASON_LABELS[entry.reason]}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${threatClass(entry.threat_level)}`}
                      >
                        {SECURITY_THREAT_LABELS[entry.threat_level]}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-on-surface-variant">
                      {entry.ip ? (
                        <Link
                          href={buildPageQuery(filterParams, { ip: entry.ip, page: '1' })}
                          className="cursor-pointer text-primary hover:underline"
                        >
                          {entry.ip}
                        </Link>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-4 py-3 max-w-[240px]">
                      <div className="font-mono text-xs text-on-surface">
                        {entry.method} {entry.path}
                      </div>
                      {entry.user_agent ? (
                        <div
                          className="mt-0.5 truncate text-[10px] text-outline"
                          title={entry.user_agent}
                        >
                          {entry.user_agent}
                        </div>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-xs tabular-nums text-on-surface-variant">
                      {entry.status_code}
                      {entry.duration_ms > 0 ? ` · ${entry.duration_ms}ms` : ''}
                    </td>
                  </tr>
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
