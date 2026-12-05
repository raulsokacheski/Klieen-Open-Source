import Link from 'next/link'
import type { ReactNode } from 'react'

import { REPORT_SOURCE_LABELS, type ReportSource } from '@/lib/reports/report-filters'
import type {
  ReportBreakdownRow,
  ReportHeatCell,
  ReportPatientRow,
  ReportPaymentRow,
  ReportSummary,
} from '@/lib/reports/report-queries'
import { formatLongDate } from '@/lib/reports/report-filters'
import {
  WEEKDAY_SHORT,
  formatCents,
  formatHours,
  formatInt,
  formatPct,
  ratioPct,
} from '@/components/dashboard/reports/advanced/report-format'

export function ReportCard({
  title,
  sub,
  children,
  action,
  className = '',
}: {
  title: string
  sub?: string
  children: ReactNode
  action?: ReactNode
  className?: string
}) {
  return (
    <section className={`flex min-w-0 flex-col rounded-3xl bg-surface-container-lowest p-4 shadow-ambient sm:p-6 ${className}`}>
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-base font-bold tracking-tight text-on-surface">{title}</h2>
          {sub ? <p className="mt-1 text-xs leading-relaxed text-on-surface-variant">{sub}</p> : null}
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
      {children}
    </section>
  )
}

function EmptyState({ text = 'Sem dados no período.' }: { text?: string }) {
  return <p className="py-8 text-center text-sm text-on-surface-variant">{text}</p>
}

/* ── Ranking genérico (serviço, profissional, unidade) ──────────────────── */

export function ReportsRankingCard({
  title,
  sub,
  rows,
  showRevenue,
  labelHeader,
  limit = 8,
}: {
  title: string
  sub?: string
  rows: ReportBreakdownRow[]
  showRevenue: boolean
  labelHeader: string
  limit?: number
}) {
  const shown = rows.slice(0, limit)
  const max = Math.max(1, ...shown.map((r) => r.done))
  const totalDone = rows.reduce((a, r) => a + r.done, 0)
  return (
    <ReportCard title={title} sub={sub}>
      {shown.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <table className="w-full min-w-[520px] text-sm">
            <thead>
              <tr className="text-left text-[10px] font-bold uppercase tracking-wide text-outline">
                <th className="pb-2 pr-3 font-bold">{labelHeader}</th>
                <th className="pb-2 pr-3 text-right font-bold">Realizados</th>
                <th className="pb-2 pr-3 text-right font-bold">Faltas</th>
                <th className="pb-2 pr-3 text-right font-bold">Canc.</th>
                {showRevenue ? <th className="pb-2 pr-3 text-right font-bold">Faturado</th> : null}
                {showRevenue ? <th className="pb-2 text-right font-bold">Ticket</th> : <th className="pb-2 text-right font-bold">Horas</th>}
              </tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.key} className="border-t border-outline-variant/25 align-middle">
                  <td className="py-2.5 pr-3">
                    <p className="max-w-[220px] truncate font-semibold text-on-surface" title={r.label}>
                      {r.label}
                    </p>
                    <div className="mt-1.5 flex items-center gap-2">
                      <div className="h-1.5 w-full max-w-[180px] overflow-hidden rounded-full bg-surface-container-high">
                        <div className="h-full rounded-full bg-primary" style={{ width: `${(r.done / max) * 100}%` }} />
                      </div>
                      <span className="text-[10px] tabular-nums text-outline">{formatPct(ratioPct(r.done, totalDone))}</span>
                    </div>
                  </td>
                  <td className="py-2.5 pr-3 text-right font-bold tabular-nums text-on-surface">{formatInt(r.done)}</td>
                  <td className="py-2.5 pr-3 text-right tabular-nums text-on-surface-variant">
                    {formatInt(r.late)}
                    {r.done + r.late > 0 ? (
                      <span className="ml-1 text-[10px] text-outline">{formatPct(ratioPct(r.late, r.done + r.late))}</span>
                    ) : null}
                  </td>
                  <td className="py-2.5 pr-3 text-right tabular-nums text-on-surface-variant">{formatInt(r.cancelled)}</td>
                  {showRevenue ? (
                    <td className="py-2.5 pr-3 text-right font-semibold tabular-nums text-on-surface">{formatCents(r.chargedCents)}</td>
                  ) : null}
                  {showRevenue ? (
                    <td className="py-2.5 text-right tabular-nums text-on-surface-variant">
                      {r.chargedCount ? formatCents(Math.round((r.chargedCents ?? 0) / r.chargedCount)) : '—'}
                    </td>
                  ) : (
                    <td className="py-2.5 text-right tabular-nums text-on-surface-variant">{formatHours(r.minutesDone)}</td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length > limit ? (
            <p className="mt-2 text-[11px] text-outline">+{rows.length - limit} itens com menos atendimentos.</p>
          ) : null}
        </div>
      )}
    </ReportCard>
  )
}

/* ── Mapa de calor dia da semana × hora ─────────────────────────────────── */

export function ReportsHeatmapCard({ cells }: { cells: ReportHeatCell[] }) {
  if (cells.length === 0) {
    return (
      <ReportCard title="Dias e horários de pico" sub="Agendados, realizados e faltas por hora marcada">
        <EmptyState />
      </ReportCard>
    )
  }
  const minH = Math.min(...cells.map((c) => c.hour), 8)
  const maxH = Math.max(...cells.map((c) => c.hour), 18)
  const hours = Array.from({ length: maxH - minH + 1 }, (_, i) => minH + i)
  const grid = new Map(cells.map((c) => [`${c.dow}-${c.hour}`, c.count]))
  const max = Math.max(1, ...cells.map((c) => c.count))
  const dowTotals = [1, 2, 3, 4, 5, 6, 7].map((d) => cells.filter((c) => c.dow === d).reduce((a, c) => a + c.count, 0))
  const maxDow = Math.max(1, ...dowTotals)
  const steps = ['bg-primary/10', 'bg-primary/25', 'bg-primary/45', 'bg-primary/65', 'bg-primary/90']

  return (
    <ReportCard title="Dias e horários de pico" sub="Agendados, realizados e faltas pela hora marcada — quanto mais escuro, mais movimento">
      <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <table className="w-full min-w-[440px] border-separate border-spacing-[3px] text-[10px]">
          <thead>
            <tr>
              <th className="w-9" />
              {hours.map((h) => (
                <th key={h} className="font-semibold tabular-nums text-outline">
                  {String(h).padStart(2, '0')}h
                </th>
              ))}
              <th className="pl-2 text-right font-semibold text-outline">Total</th>
            </tr>
          </thead>
          <tbody>
            {[1, 2, 3, 4, 5, 6, 7].map((d, di) => (
              <tr key={d}>
                <th className="pr-1 text-left text-[11px] font-semibold text-on-surface-variant">{WEEKDAY_SHORT[d - 1]}</th>
                {hours.map((h) => {
                  const v = grid.get(`${d}-${h}`) ?? 0
                  const idx = v === 0 ? -1 : Math.min(steps.length - 1, Math.floor((v / max) * steps.length - 0.0001))
                  return (
                    <td
                      key={h}
                      title={`${WEEKDAY_SHORT[d - 1]} ${String(h).padStart(2, '0')}h: ${v} agendamento${v === 1 ? '' : 's'}`}
                      className={`h-7 min-w-6 rounded-md text-center tabular-nums ${
                        idx < 0 ? 'bg-surface-container-low text-transparent' : `${steps[idx]} ${idx >= 3 ? 'text-on-primary' : 'text-on-surface'}`
                      }`}
                    >
                      {v > 0 ? v : ''}
                    </td>
                  )
                })}
                <td className="pl-2">
                  <div className="flex items-center justify-end gap-1.5">
                    <div className="h-1.5 w-12 overflow-hidden rounded-full bg-surface-container-high">
                      <div className="h-full rounded-full bg-primary" style={{ width: `${(dowTotals[di] / maxDow) * 100}%` }} />
                    </div>
                    <span className="w-7 text-right text-[11px] font-semibold tabular-nums text-on-surface">{dowTotals[di]}</span>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </ReportCard>
  )
}

/* ── Barras de composição (2+ partes) ───────────────────────────────────── */

function SplitBar({
  parts,
}: {
  parts: { label: string; value: number; className: string; hint?: string }[]
}) {
  const total = parts.reduce((a, p) => a + p.value, 0)
  return (
    <div>
      <div className="flex h-3 w-full gap-0.5 overflow-hidden rounded-full bg-surface-container-high" aria-hidden>
        {total > 0
          ? parts.map((p) =>
              p.value > 0 ? (
                <div key={p.label} className={`h-full ${p.className}`} style={{ width: `${(p.value / total) * 100}%` }} />
              ) : null,
            )
          : null}
      </div>
      <ul className="mt-3 space-y-1.5">
        {parts.map((p) => (
          <li key={p.label} className="flex items-center justify-between gap-2 text-sm">
            <span className="flex min-w-0 items-center gap-2 text-on-surface-variant">
              <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${p.className}`} />
              <span className="truncate">{p.label}</span>
            </span>
            <span className="shrink-0 tabular-nums">
              <span className="font-bold text-on-surface">{formatInt(p.value)}</span>
              <span className="ml-1.5 text-xs text-outline">{formatPct(ratioPct(p.value, total))}</span>
              {p.hint ? <span className="ml-1.5 text-xs text-outline">· {p.hint}</span> : null}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function ReportsPatientsMixCard({ s }: { s: ReportSummary }) {
  return (
    <ReportCard title="Pacientes" sub={`${formatInt(s.patients)} pacientes únicos agendados ou atendidos`}>
      {s.patients === 0 ? (
        <EmptyState />
      ) : (
        <div className="space-y-5">
          <SplitBar
            parts={[
              { label: 'Novos (primeira vez)', value: s.newPatients, className: 'bg-primary' },
              { label: 'Recorrentes', value: s.returningPatients, className: 'bg-primary/35' },
            ]}
          />
          <div>
            <p className="mb-2 text-[10px] font-bold uppercase tracking-wide text-outline">Atendimentos realizados</p>
            <SplitBar
              parts={[
                { label: 'Particular', value: s.particularDone, className: 'bg-secondary' },
                { label: 'Convênio', value: s.convenioDone, className: 'bg-tertiary' },
              ]}
            />
          </div>
          {s.avgLeadDays != null ? (
            <p className="rounded-xl bg-surface-container-low px-3 py-2 text-xs text-on-surface-variant">
              Antecedência média entre o pedido e a consulta:{' '}
              <strong className="text-on-surface">{s.avgLeadDays.toLocaleString('pt-BR')} dias</strong>
            </p>
          ) : null}
        </div>
      )}
    </ReportCard>
  )
}

export function ReportsSourceCard({ rows }: { rows: ReportBreakdownRow[] }) {
  const tone: Record<string, string> = {
    public: 'bg-primary',
    dashboard_scheduled: 'bg-secondary',
    walk_in: 'bg-tertiary',
    legacy: 'bg-outline',
  }
  const total = rows.reduce((a, r) => a + r.total, 0)
  return (
    <ReportCard title="Origem dos agendamentos" sub="Página pública × equipe × avulsos — e quanto cada canal realmente comparece">
      {total === 0 ? (
        <EmptyState />
      ) : (
        <>
          <SplitBar
            parts={rows.map((r) => ({
              label: REPORT_SOURCE_LABELS[r.key as ReportSource] ?? r.label,
              value: r.total,
              className: tone[r.key] ?? 'bg-outline',
              hint:
                r.done + r.late > 0
                  ? `${formatPct(ratioPct(r.done, r.done + r.late))} compar.`
                  : undefined,
            }))}
          />
        </>
      )}
    </ReportCard>
  )
}

export function ReportsConvenioCard({ rows, convenioDone }: { rows: ReportBreakdownRow[]; convenioDone: number }) {
  const max = Math.max(1, ...rows.map((r) => r.done))
  return (
    <ReportCard title="Convênios mais usados" sub={`${formatInt(convenioDone)} atendimentos realizados com convênio informado`}>
      {rows.length === 0 ? (
        <EmptyState text="Nenhum convênio informado no período." />
      ) : (
        <ul className="space-y-2.5">
          {rows.slice(0, 8).map((r) => (
            <li key={r.key}>
              <div className="mb-1 flex items-center justify-between gap-2 text-sm">
                <span className="truncate font-medium text-on-surface">{r.label}</span>
                <span className="shrink-0 text-xs tabular-nums text-on-surface-variant">
                  <strong className="text-on-surface">{formatInt(r.done)}</strong> realizados · {formatInt(r.total)} agend.
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-surface-container-high">
                <div className="h-full rounded-full bg-tertiary" style={{ width: `${(r.done / max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
    </ReportCard>
  )
}

export function ReportsPaymentsCard({
  rows,
  s,
  financeiroHref,
}: {
  rows: ReportPaymentRow[]
  s: ReportSummary
  financeiroHref: string
}) {
  const total = rows.reduce((a, r) => a + r.cents, 0)
  const max = Math.max(1, ...rows.map((r) => r.cents))
  return (
    <ReportCard
      title="Recebimentos por forma de pagamento"
      sub={`${formatInt(s.chargedCount ?? 0)} cobrados · ${formatInt(s.notChargedCount ?? 0)} sem cobrança · ${formatInt(s.billingPendingCount ?? 0)} sem registro`}
      action={
        <Link
          href={financeiroHref}
          className="inline-flex h-8 cursor-pointer items-center rounded-lg px-2.5 text-xs font-semibold text-primary hover:bg-primary/8"
        >
          Ver lançamentos
        </Link>
      }
    >
      {rows.length === 0 ? (
        <EmptyState text="Nenhuma cobrança registrada no período." />
      ) : (
        <ul className="space-y-2.5">
          {rows.map((r) => (
            <li key={r.method}>
              <div className="mb-1 flex items-center justify-between gap-2 text-sm">
                <span className="truncate font-medium text-on-surface">{r.label}</span>
                <span className="shrink-0 text-xs tabular-nums text-on-surface-variant">
                  <strong className="text-on-surface">{formatCents(r.cents)}</strong> · {formatPct(ratioPct(r.cents, total))} · {formatInt(r.count)}×
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-surface-container-high">
                <div className="h-full rounded-full bg-secondary" style={{ width: `${(r.cents / max) * 100}%` }} />
              </div>
            </li>
          ))}
        </ul>
      )}
      {(s.upcomingPriceCents ?? 0) > 0 ? (
        <p className="mt-4 rounded-xl bg-surface-container-low px-3 py-2 text-xs text-on-surface-variant">
          Previsão pela tabela de preços dos particulares ainda a acontecer no período:{' '}
          <strong className="text-on-surface">{formatCents(s.upcomingPriceCents)}</strong>
        </p>
      ) : null}
    </ReportCard>
  )
}

export function ReportsTopPatientsCard({ rows, showRevenue }: { rows: ReportPatientRow[]; showRevenue: boolean }) {
  return (
    <ReportCard title="Pacientes mais frequentes" sub="Ordenados por atendimentos realizados no período">
      {rows.length === 0 ? (
        <EmptyState />
      ) : (
        <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <table className="w-full min-w-[460px] text-sm">
            <thead>
              <tr className="text-left text-[10px] font-bold uppercase tracking-wide text-outline">
                <th className="pb-2 pr-3">Paciente</th>
                <th className="pb-2 pr-3 text-right">Realizados</th>
                <th className="pb-2 pr-3 text-right">Faltas</th>
                {showRevenue ? <th className="pb-2 pr-3 text-right">Faturado</th> : null}
                <th className="pb-2 text-right">Último atend.</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key} className="border-t border-outline-variant/25">
                  <td className="py-2.5 pr-3">
                    <span className="font-semibold text-on-surface">{r.name}</span>
                    {r.isNew ? (
                      <span className="ml-2 rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold text-primary">novo</span>
                    ) : null}
                  </td>
                  <td className="py-2.5 pr-3 text-right font-bold tabular-nums text-on-surface">{formatInt(r.done)}</td>
                  <td className={`py-2.5 pr-3 text-right tabular-nums ${r.late >= 2 ? 'font-semibold text-error' : 'text-on-surface-variant'}`}>
                    {formatInt(r.late)}
                  </td>
                  {showRevenue ? (
                    <td className="py-2.5 pr-3 text-right tabular-nums text-on-surface">{formatCents(r.chargedCents)}</td>
                  ) : null}
                  <td className="py-2.5 text-right tabular-nums text-on-surface-variant">
                    {r.lastDate ? formatLongDate(r.lastDate) : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </ReportCard>
  )
}
