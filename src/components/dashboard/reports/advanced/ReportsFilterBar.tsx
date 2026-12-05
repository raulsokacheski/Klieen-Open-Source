'use client'

import { usePathname, useRouter } from 'next/navigation'
import { useState, useTransition } from 'react'
import { CalendarRange, Filter, Loader2, RotateCcw, SlidersHorizontal } from 'lucide-react'

import {
  REPORT_COMPARE_LABELS,
  REPORT_PAYER_LABELS,
  REPORT_PRESET_LABELS,
  REPORT_SOURCE_LABELS,
  activeDimensionFilterCount,
  reportFiltersToQuery,
  type ReportCompare,
  type ReportFilters,
  type ReportPayer,
  type ReportPreset,
  type ReportSource,
} from '@/lib/reports/report-filters'

type Option = { id: string; name: string; inactive?: boolean }

const PRESET_ORDER: ReportPreset[] = [
  'today',
  '7d',
  '30d',
  'month',
  'last_month',
  '90d',
  'year',
  'last_year',
  'custom',
]

const SELECT_CLASS =
  'h-10 w-full min-w-0 cursor-pointer rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 text-sm text-on-surface outline-none transition-colors focus:border-primary disabled:cursor-not-allowed disabled:opacity-60'

export function ReportsFilterBar({
  filters,
  professionals,
  locations,
  services,
  periodLabel,
  compareLabel,
  unitLabel,
}: {
  filters: ReportFilters
  professionals: Option[]
  locations: Option[]
  services: Option[]
  periodLabel: string
  compareLabel: string | null
  unitLabel?: string | null
}) {
  const router = useRouter()
  const pathname = usePathname()
  const [pending, startTransition] = useTransition()
  const [customFrom, setCustomFrom] = useState(filters.from)
  const [customTo, setCustomTo] = useState(filters.to)
  const [showCustom, setShowCustom] = useState(filters.preset === 'custom')
  const [showMore, setShowMore] = useState(activeDimensionFilterCount(filters) > 0)

  function navigate(next: ReportFilters) {
    const qs = reportFiltersToQuery(next).toString()
    startTransition(() => {
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
    })
  }

  function update(patch: Partial<ReportFilters>) {
    navigate({ ...filters, ...patch })
  }

  function choosePreset(p: ReportPreset) {
    if (p === 'custom') {
      setShowCustom(true)
      return
    }
    setShowCustom(false)
    update({ preset: p })
  }

  function applyCustom() {
    if (!customFrom || !customTo) return
    const [from, to] = customFrom <= customTo ? [customFrom, customTo] : [customTo, customFrom]
    update({ preset: 'custom', from, to })
  }

  const dimCount = activeDimensionFilterCount(filters)
  const isDefault =
    filters.preset === 'month' && filters.compare === 'previous' && dimCount === 0

  return (
    <section
      aria-label="Filtros do relatório"
      className="relative rounded-3xl bg-surface-container-lowest p-4 shadow-ambient sm:p-5"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-2">
          <CalendarRange className="h-4 w-4 shrink-0 text-primary" />
          <p className="min-w-0 truncate text-sm font-semibold text-on-surface">
            {periodLabel}
            {unitLabel ? <span className="font-normal text-on-surface-variant"> · {unitLabel}</span> : null}
            {compareLabel ? (
              <span className="font-normal text-on-surface-variant"> · comparando com {compareLabel}</span>
            ) : null}
          </p>
          {pending ? <Loader2 className="h-4 w-4 shrink-0 animate-spin text-primary" aria-label="Atualizando" /> : null}
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setShowMore((v) => !v)}
            aria-expanded={showMore}
            className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-xl border border-outline-variant/60 px-3 text-xs font-semibold text-on-surface transition-colors hover:bg-surface-container lg:hidden"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Filtros
            {dimCount > 0 ? (
              <span className="rounded-full bg-primary px-1.5 text-[10px] font-bold text-on-primary">{dimCount}</span>
            ) : null}
          </button>
          {!isDefault ? (
            <button
              type="button"
              onClick={() => {
                setShowCustom(false)
                startTransition(() => router.replace(pathname, { scroll: false }))
              }}
              className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl px-3 text-xs font-semibold text-on-surface-variant transition-colors hover:bg-surface-container"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Limpar
            </button>
          ) : null}
        </div>
      </div>

      <div className="-mx-4 mt-3 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
        <div className="flex w-max gap-1.5 sm:w-auto sm:flex-wrap" role="group" aria-label="Período">
          {PRESET_ORDER.map((p) => {
            const active = p === 'custom' ? showCustom || filters.preset === 'custom' : !showCustom && filters.preset === p
            return (
              <button
                key={p}
                type="button"
                aria-pressed={active}
                onClick={() => choosePreset(p)}
                className={`h-9 shrink-0 cursor-pointer whitespace-nowrap rounded-full px-3.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-primary text-on-primary'
                    : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container'
                }`}
              >
                {REPORT_PRESET_LABELS[p]}
              </button>
            )
          })}
        </div>
      </div>

      <p className="mt-3 text-[11px] leading-relaxed text-on-surface-variant">
        Tudo neste relatório usa a data da consulta. Um cancelamento feito hoje de uma consulta de amanhã aparece no dia da consulta.
      </p>

      {showCustom ? (
        <div className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:items-end">
          <label className="flex min-w-0 flex-col gap-1">
            <span className="text-[11px] font-semibold text-on-surface-variant">De</span>
            <input
              type="date"
              value={customFrom}
              max={customTo || undefined}
              onChange={(e) => setCustomFrom(e.target.value)}
              className={SELECT_CLASS}
            />
          </label>
          <label className="flex min-w-0 flex-col gap-1">
            <span className="text-[11px] font-semibold text-on-surface-variant">Até</span>
            <input
              type="date"
              value={customTo}
              min={customFrom || undefined}
              onChange={(e) => setCustomTo(e.target.value)}
              className={SELECT_CLASS}
            />
          </label>
          <button
            type="button"
            onClick={applyCustom}
            disabled={!customFrom || !customTo || pending}
            className="col-span-2 inline-flex h-10 cursor-pointer items-center justify-center rounded-xl bg-primary px-5 text-sm font-semibold text-on-primary transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50 sm:col-span-1"
          >
            Aplicar período
          </button>
          <p className="col-span-2 text-[11px] text-outline sm:ml-2 sm:self-center">Até 2 anos por consulta.</p>
        </div>
      ) : null}

      <div
        className={`mt-4 grid-cols-1 gap-3 border-t border-outline-variant/30 pt-4 sm:grid-cols-2 lg:grid lg:grid-cols-3 xl:grid-cols-6 ${
          showMore ? 'grid' : 'hidden'
        }`}
      >
          <FilterSelect
            label="Comparar com"
            value={filters.compare}
            onChange={(v) => update({ compare: v as ReportCompare })}
            disabled={pending}
            options={(Object.keys(REPORT_COMPARE_LABELS) as ReportCompare[]).map((k) => ({
              value: k,
              label: REPORT_COMPARE_LABELS[k],
            }))}
          />
          {professionals.length > 1 ? (
            <FilterSelect
              label="Profissional"
              value={filters.professionalId ?? ''}
              onChange={(v) => update({ professionalId: v || null })}
              disabled={pending}
              options={[
                { value: '', label: 'Todos' },
                ...professionals.map((o) => ({ value: o.id, label: o.name })),
              ]}
            />
          ) : null}
          {locations.length > 1 ? (
            <FilterSelect
              label="Unidade"
              value={filters.locationId ?? ''}
              onChange={(v) => update({ locationId: v || null })}
              disabled={pending}
              options={[
                { value: '', label: 'Todas' },
                ...locations.map((o) => ({
                  value: o.id,
                  label: o.inactive ? `${o.name} (inativa)` : o.name,
                })),
              ]}
            />
          ) : null}
          {services.length > 0 ? (
            <FilterSelect
              label="Serviço"
              value={filters.serviceId ?? ''}
              onChange={(v) => update({ serviceId: v || null })}
              disabled={pending}
              options={[
                { value: '', label: 'Todos' },
                ...services.map((o) => ({
                  value: o.id,
                  label: o.inactive ? `${o.name} (inativo)` : o.name,
                })),
              ]}
            />
          ) : null}
          <FilterSelect
            label="Origem"
            value={filters.source ?? ''}
            onChange={(v) => update({ source: (v || null) as ReportSource | null })}
            disabled={pending}
            options={[
              { value: '', label: 'Todas' },
              ...(Object.keys(REPORT_SOURCE_LABELS) as ReportSource[]).map((k) => ({
                value: k,
                label: REPORT_SOURCE_LABELS[k],
              })),
            ]}
          />
          <FilterSelect
            label="Pagamento"
            value={filters.payer ?? ''}
            onChange={(v) => update({ payer: (v || null) as ReportPayer | null })}
            disabled={pending}
            options={[
              { value: '', label: 'Convênio e particular' },
              ...(Object.keys(REPORT_PAYER_LABELS) as ReportPayer[]).map((k) => ({
                value: k,
                label: REPORT_PAYER_LABELS[k],
              })),
            ]}
          />
      </div>

      {dimCount > 0 && !showMore ? (
        <p className="mt-3 flex items-center gap-1.5 text-[11px] text-on-surface-variant lg:hidden">
          <Filter className="h-3 w-3" />
          {dimCount === 1 ? '1 filtro ativo' : `${dimCount} filtros ativos`}
        </p>
      ) : null}

      {pending ? (
        <div className="pointer-events-none absolute inset-x-6 bottom-0 h-0.5 overflow-hidden rounded-full">
          <div className="h-full w-1/3 animate-pulse rounded-full bg-primary" />
        </div>
      ) : null}
    </section>
  )
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
  disabled,
}: {
  label: string
  value: string
  onChange: (v: string) => void
  options: { value: string; label: string }[]
  disabled?: boolean
}) {
  return (
    <label className="flex min-w-0 flex-col gap-1">
      <span className="text-[11px] font-semibold text-on-surface-variant">{label}</span>
      <select
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        className={SELECT_CLASS}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  )
}
