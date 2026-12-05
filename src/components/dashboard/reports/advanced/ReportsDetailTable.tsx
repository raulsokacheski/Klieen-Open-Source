'use client'

import { useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Download, Search } from 'lucide-react'

import { STATUS_META, formatReportPhone } from '@/components/dashboard/reports/reports-format'
import { REPORT_SOURCE_LABELS, formatLongDate, type ReportSource } from '@/lib/reports/report-filters'
import type { BookingStatus, ReportDetailRow } from '@/lib/reports/report-queries'
import { formatCents, formatInt } from '@/components/dashboard/reports/advanced/report-format'

const PAGE_SIZE = 25
const STATUS_ORDER: BookingStatus[] = ['done', 'scheduled', 'pending', 'contacted', 'late', 'cancelled']

function normalize(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

export function ReportsDetailTable({
  rows,
  totalCount,
  truncated,
  showRevenue,
  exportHref,
}: {
  rows: ReportDetailRow[]
  totalCount: number
  truncated: boolean
  showRevenue: boolean
  exportHref: string
}) {
  const [q, setQ] = useState('')
  const [status, setStatus] = useState<BookingStatus | 'all'>('all')
  const [page, setPage] = useState(0)

  const counts = useMemo(() => {
    const m = new Map<BookingStatus, number>()
    for (const r of rows) m.set(r.status, (m.get(r.status) ?? 0) + 1)
    return m
  }, [rows])

  const filtered = useMemo(() => {
    const nq = normalize(q.trim())
    const digits = q.replace(/\D/g, '')
    return rows.filter((r) => {
      if (status !== 'all' && r.status !== status) return false
      if (!nq) return true
      if (digits.length >= 4 && r.patientPhone.replace(/\D/g, '').includes(digits)) return true
      return (
        normalize(r.patientName).includes(nq) ||
        normalize(r.service).includes(nq) ||
        normalize(r.professional).includes(nq) ||
        normalize(r.convenio ?? '').includes(nq)
      )
    })
  }, [rows, q, status])

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const current = Math.min(page, pages - 1)
  const pageRows = filtered.slice(current * PAGE_SIZE, current * PAGE_SIZE + PAGE_SIZE)

  return (
    <section className="min-w-0 rounded-3xl bg-surface-container-lowest p-4 shadow-ambient sm:p-6">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-base font-bold tracking-tight text-on-surface">Lista detalhada</h2>
          <p className="mt-1 text-xs text-on-surface-variant">
            {truncated
              ? `Mostrando os ${formatInt(rows.length)} mais recentes de ${formatInt(totalCount)}. O CSV traz o período inteiro.`
              : `${formatInt(totalCount)} agendamentos, pela data da consulta.`}
          </p>
        </div>
        <a
          href={exportHref}
          className="inline-flex h-10 shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl border border-primary/40 bg-primary/8 px-4 text-sm font-semibold text-primary transition-colors hover:bg-primary/12"
        >
          <Download className="h-4 w-4" />
          Exportar CSV
        </a>
      </div>

      <div className="mb-3 flex flex-col gap-2 lg:flex-row lg:items-center">
        <label className="relative min-w-0 lg:w-72">
          <span className="sr-only">Buscar</span>
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-outline" />
          <input
            type="search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value)
              setPage(0)
            }}
            placeholder="Paciente, telefone, serviço, convênio…"
            className="h-10 w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest pl-9 pr-3 text-sm text-on-surface outline-none focus:border-primary"
          />
        </label>
        <div className="-mx-4 overflow-x-auto px-4 lg:mx-0 lg:px-0">
          <div className="flex w-max gap-1.5">
            {(['all', ...STATUS_ORDER] as const).map((s) => {
              const n = s === 'all' ? rows.length : counts.get(s) ?? 0
              if (s !== 'all' && n === 0) return null
              const active = status === s
              return (
                <button
                  key={s}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    setStatus(s)
                    setPage(0)
                  }}
                  className={`h-8 shrink-0 cursor-pointer whitespace-nowrap rounded-full px-3 text-xs font-semibold transition-colors ${
                    active ? 'bg-primary text-on-primary' : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container'
                  }`}
                >
                  {s === 'all' ? 'Todos' : STATUS_META[s].label} · {formatInt(n)}
                </button>
              )
            })}
          </div>
        </div>
      </div>

      {pageRows.length === 0 ? (
        <p className="py-10 text-center text-sm text-on-surface-variant">Nenhum agendamento encontrado.</p>
      ) : (
        <>
          {/* Celular: cartões */}
          <ul className="space-y-2 md:hidden">
            {pageRows.map((r) => (
              <li key={r.id} className="rounded-2xl bg-surface-container-low p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-on-surface">{r.patientName}</p>
                    <p className="text-xs text-on-surface-variant">
                      {r.date ? formatLongDate(r.date) : 'Sem data'}
                      {r.time ? ` · ${r.time}` : ''}
                    </p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${STATUS_META[r.status].badgeClass}`}>
                    {STATUS_META[r.status].label}
                  </span>
                </div>
                <p className="mt-1.5 truncate text-xs text-on-surface-variant">
                  {[r.service, r.professional, r.convenio ? `Convênio ${r.convenio}` : 'Particular'].filter(Boolean).join(' · ')}
                </p>
                {showRevenue && r.billingCharged ? (
                  <p className="mt-1 text-xs font-semibold text-on-surface">{formatCents(r.amountCents)}</p>
                ) : null}
              </li>
            ))}
          </ul>

          {/* Desktop: tabela */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-[10px] font-bold uppercase tracking-wide text-outline">
                  <th className="pb-2 pr-3">Data</th>
                  <th className="pb-2 pr-3">Paciente</th>
                  <th className="pb-2 pr-3">Serviço</th>
                  <th className="pb-2 pr-3">Profissional</th>
                  <th className="pb-2 pr-3">Pagamento</th>
                  <th className="pb-2 pr-3">Origem</th>
                  <th className="pb-2 pr-3">Status</th>
                  {showRevenue ? <th className="pb-2 text-right">Valor</th> : null}
                </tr>
              </thead>
              <tbody>
                {pageRows.map((r) => (
                  <tr key={r.id} className="border-t border-outline-variant/25 align-top">
                    <td className="whitespace-nowrap py-2.5 pr-3 tabular-nums text-on-surface">
                      {r.date ? formatLongDate(r.date) : '—'}
                      <span className="block text-[11px] text-outline">{r.time ?? ''}</span>
                    </td>
                    <td className="py-2.5 pr-3">
                      <span className="block max-w-[200px] truncate font-semibold text-on-surface" title={r.patientName}>
                        {r.patientName}
                      </span>
                      <span className="text-[11px] text-outline">{r.patientPhone ? formatReportPhone(r.patientPhone) : ''}</span>
                    </td>
                    <td className="max-w-[180px] truncate py-2.5 pr-3 text-on-surface-variant" title={r.service}>
                      {r.service || '—'}
                    </td>
                    <td className="max-w-[140px] truncate py-2.5 pr-3 text-on-surface-variant">{r.professional || '—'}</td>
                    <td className="max-w-[140px] truncate py-2.5 pr-3 text-on-surface-variant">{r.convenio ?? 'Particular'}</td>
                    <td className="whitespace-nowrap py-2.5 pr-3 text-xs text-on-surface-variant">
                      {REPORT_SOURCE_LABELS[(r.source ?? 'legacy') as ReportSource] ?? '—'}
                    </td>
                    <td className="py-2.5 pr-3">
                      <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold ${STATUS_META[r.status].badgeClass}`}>
                        {STATUS_META[r.status].label}
                      </span>
                    </td>
                    {showRevenue ? (
                      <td className="whitespace-nowrap py-2.5 text-right tabular-nums">
                        {r.billingCharged ? (
                          <span className="font-semibold text-on-surface">{formatCents(r.amountCents)}</span>
                        ) : r.status === 'done' ? (
                          <span className="text-[11px] text-outline">{r.billingCharged === false ? 'Sem cobrança' : 'Sem registro'}</span>
                        ) : (
                          <span className="text-outline">—</span>
                        )}
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-4 flex items-center justify-between gap-2 text-xs text-on-surface-variant">
            <span>
              {formatInt(current * PAGE_SIZE + 1)}–{formatInt(current * PAGE_SIZE + pageRows.length)} de {formatInt(filtered.length)}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setPage(Math.max(0, current - 1))}
                disabled={current === 0}
                aria-label="Página anterior"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl hover:bg-surface-container disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="tabular-nums">
                {current + 1}/{pages}
              </span>
              <button
                type="button"
                onClick={() => setPage(Math.min(pages - 1, current + 1))}
                disabled={current >= pages - 1}
                aria-label="Próxima página"
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl hover:bg-surface-container disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </>
      )}
    </section>
  )
}
