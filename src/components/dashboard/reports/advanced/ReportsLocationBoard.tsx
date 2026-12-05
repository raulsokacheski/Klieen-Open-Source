import Link from 'next/link'

import type { ReportBreakdownRow } from '@/lib/reports/report-queries'
import { reportFiltersToQuery, type ReportFilters } from '@/lib/reports/report-filters'
import { formatCents, formatInt } from '@/components/dashboard/reports/advanced/report-format'

type LocationOption = { id: string; name: string; inactive?: boolean }

const EMPTY: ReportBreakdownRow = {
  key: '',
  label: '',
  total: 0,
  done: 0,
  late: 0,
  cancelled: 0,
  chargedCents: null,
  chargedCount: null,
  minutesDone: 0,
}

function reportHref(filters: ReportFilters, locationId: string | null): string {
  const q = reportFiltersToQuery({ ...filters, locationId }).toString()
  return q ? `/p/dashboard/reports?${q}` : '/p/dashboard/reports'
}

function sameId(a: string | null, b: string): boolean {
  return a != null && a.toLowerCase() === b.toLowerCase()
}

export function ReportsLocationBoard({
  locations,
  rows,
  filters,
  showRevenue,
}: {
  locations: LocationOption[]
  rows: ReportBreakdownRow[]
  filters: ReportFilters
  showRevenue: boolean
}) {
  const byKey = new Map(rows.map((row) => [row.key.toLowerCase(), row]))
  const units = locations
    .filter((loc) => {
      const stats = byKey.get(loc.id.toLowerCase())
      return !loc.inactive || (stats?.total ?? 0) > 0 || sameId(filters.locationId, loc.id)
    })
    .map((loc) => ({
      id: loc.id,
      name: loc.inactive ? `${loc.name} (inativa)` : loc.name,
      stats: byKey.get(loc.id.toLowerCase()) ?? { ...EMPTY, key: loc.id, label: loc.name },
    }))
    .sort((a, b) => b.stats.total - a.stats.total || a.name.localeCompare(b.name, 'pt-BR'))

  const unassigned = byKey.get('-')
  const show = units.length > 1 || (units.length === 1 && (unassigned?.total ?? 0) > 0)
  if (!show) return null

  const activeId = filters.locationId

  return (
    <section aria-labelledby="por-unidade" className="flex min-w-0 flex-col gap-4">
      <header className="flex flex-col gap-2 px-1 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 id="por-unidade" className="text-sm font-bold tracking-tight text-on-surface">
            Por unidade
          </h2>
          <p className="mt-1 max-w-3xl text-xs leading-relaxed text-on-surface-variant">
            {activeId
              ? 'O restante desta página está nesta unidade. As outras ficam aqui para comparar.'
              : 'Cada unidade com os números do período. Abra uma para ver o relatório só dela.'}
          </p>
        </div>
        {activeId ? (
          <Link
            href={reportHref(filters, null)}
            className="cursor-pointer text-sm font-semibold text-primary"
          >
            Ver todas as unidades
          </Link>
        ) : null}
      </header>

      <ul className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
        {units.map((unit) => {
          const active = sameId(activeId, unit.id)
          return (
            <li key={unit.id}>
              <Link
                href={reportHref(filters, unit.id)}
                aria-current={active ? 'true' : undefined}
                className={`flex h-full cursor-pointer flex-col gap-3 rounded-3xl p-4 shadow-ambient transition-colors sm:p-5 ${
                  active
                    ? 'bg-primary/8 ring-1 ring-primary/30'
                    : 'bg-surface-container-lowest hover:bg-surface-container-low'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <h3 className="min-w-0 truncate text-base font-bold text-on-surface" title={unit.name}>
                    {unit.name}
                  </h3>
                  <span className="shrink-0 text-[11px] font-semibold text-primary">
                    {active ? 'Aberta' : 'Abrir'}
                  </span>
                </div>
                <UnitStats stats={unit.stats} showRevenue={showRevenue} />
              </Link>
            </li>
          )
        })}
        {unassigned && unassigned.total > 0 ? (
          <li className="rounded-3xl bg-surface-container-low p-4 sm:p-5">
            <h3 className="text-base font-bold text-on-surface">Sem unidade</h3>
            <p className="mt-1 text-xs text-on-surface-variant">Consultas do período sem unidade marcada.</p>
            <div className="mt-3">
              <UnitStats stats={unassigned} showRevenue={showRevenue} />
            </div>
          </li>
        ) : null}
      </ul>
    </section>
  )
}

function UnitStats({ stats, showRevenue }: { stats: ReportBreakdownRow; showRevenue: boolean }) {
  const items = [
    { label: 'Agendamentos', value: formatInt(stats.total) },
    { label: 'Realizados', value: formatInt(stats.done) },
    { label: 'Faltas', value: formatInt(stats.late) },
    { label: 'Cancelados', value: formatInt(stats.cancelled) },
  ]
  return (
    <dl className="grid grid-cols-2 gap-x-3 gap-y-2">
      {items.map((item) => (
        <div key={item.label}>
          <dt className="text-[10px] font-bold uppercase tracking-wide text-outline">{item.label}</dt>
          <dd className="text-lg font-extrabold tabular-nums text-on-surface">{item.value}</dd>
        </div>
      ))}
      {showRevenue ? (
        <div className="col-span-2">
          <dt className="text-[10px] font-bold uppercase tracking-wide text-outline">Faturado</dt>
          <dd className="text-lg font-extrabold tabular-nums text-on-surface">{formatCents(stats.chargedCents)}</dd>
        </div>
      ) : null}
    </dl>
  )
}
