'use client'

import { useMemo, useState, useId } from 'react'
import { useRouter, usePathname } from 'next/navigation'
import type { BookingRequest } from '@/lib/actions/booking-request'
import { useProfessionalFilter } from '@/app/(dashboard)/ProfessionalFilterContext'
import { ListViewModeToggle } from '@/components/dashboard/ListViewModeToggle'
import { usePersistedViewMode } from '@/hooks/usePersistedViewMode'
import {
  PeriodBookingCard,
  PeriodBookingDenseRow,
  PeriodBookingListRow,
  formatBookingDate,
} from './PeriodBookingItem'
import {
  User,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  SlidersHorizontal,
} from 'lucide-react'
import { ClinicalDateField } from '@/components/clinical-documents/ClinicalDateField'

const CONSULTAS_VIEW_STORAGE_KEY = 'klieen:p-dashboard:consultas-view'

function p2(n: number) {
  return String(n).padStart(2, '0')
}

function formatIsoLocal(d: Date) {
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`
}

function monthBoundsContaining(anchorIso: string): { from: string; to: string } {
  const [y, m] = anchorIso.split('-').map(Number)
  const start = new Date(y, m - 1, 1)
  const end = new Date(y, m, 0)
  return { from: formatIsoLocal(start), to: formatIsoLocal(end) }
}

function shiftMonthBounds(currentFromIso: string, delta: number): { from: string; to: string } {
  const [y, m] = currentFromIso.split('-').map(Number)
  const anchor = new Date(y, m - 1 + delta, 15)
  return monthBoundsContaining(formatIsoLocal(anchor))
}

export function currentMonthBounds(): { from: string; to: string } {
  const n = new Date()
  return monthBoundsContaining(formatIsoLocal(n))
}

function todayBounds(): { from: string; to: string } {
  const t = formatIsoLocal(new Date())
  return { from: t, to: t }
}

function thisWeekBounds(): { from: string; to: string } {
  const now = new Date()
  const dow = now.getDay()
  const offsetMonday = dow === 0 ? -6 : 1 - dow
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offsetMonday)
  const sunday = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6)
  return { from: formatIsoLocal(monday), to: formatIsoLocal(sunday) }
}

function boundsMatch(
  a: { from: string; to: string },
  b: { from: string; to: string },
): boolean {
  return a.from === b.from && a.to === b.to
}

export function ConsultasPeriodoPanel({
  requests,
  periodFrom,
  periodTo,
  includeCancelled,
  mostrarConcluidos,
}: {
  requests: BookingRequest[]
  periodFrom: string
  periodTo: string
  includeCancelled: boolean
  mostrarConcluidos: boolean
}) {
  const router = useRouter()
  const pathname = usePathname()
  const { selectedProfId, professionals, mounted } = useProfessionalFilter()
  const { mode: viewMode, setMode: setViewMode, hydrated } = usePersistedViewMode(
    CONSULTAS_VIEW_STORAGE_KEY,
    'list',
  )

  const [localFrom, setLocalFrom] = useState(periodFrom)
  const [localTo, setLocalTo] = useState(periodTo)
  const [filtersExpanded, setFiltersExpanded] = useState(false)
  const filtersPanelId = useId()

  const selectedProf = useMemo(
    () => professionals.find((p) => p.id === selectedProfId) ?? null,
    [professionals, selectedProfId],
  )

  const requestsAfterFilters = useMemo(() => {
    let list = requests
    if (!mostrarConcluidos) {
      list = list.filter((r) => r.status !== 'done')
    }
    return list
  }, [requests, mostrarConcluidos])

  const filteredRequests = useMemo(() => {
    if (!mounted || !selectedProfId) return requestsAfterFilters
    return requestsAfterFilters.filter((r) => r.professional_id === selectedProfId)
  }, [requestsAfterFilters, selectedProfId, mounted])

  const periodLabel = useMemo(() => {
    const a = formatBookingDate(periodFrom)
    const b = formatBookingDate(periodTo)
    if (a && b) return `${a} – ${b}`
    return ''
  }, [periodFrom, periodTo])

  const periodCurrent = useMemo(
    () => ({ from: periodFrom, to: periodTo }),
    [periodFrom, periodTo],
  )

  const presetActive = useMemo(() => {
    if (boundsMatch(periodCurrent, todayBounds())) return 'today' as const
    if (boundsMatch(periodCurrent, thisWeekBounds())) return 'week' as const
    if (boundsMatch(periodCurrent, currentMonthBounds())) return 'month' as const
    return null
  }, [periodCurrent])

  function pushSearchParams(
    from: string,
    to: string,
    opts: {
      cancelados: boolean
      mostrarConcluidos: boolean
    },
  ) {
    const q = new URLSearchParams({ from, to })
    if (opts.cancelados) q.set('cancelados', '1')
    if (opts.mostrarConcluidos) q.set('mostrar_concluidos', '1')
    router.replace(`${pathname}?${q.toString()}`)
  }

  const chipClass = (preset: 'today' | 'week' | 'month') =>
    [
      'inline-flex shrink-0 items-center rounded-md px-2.5 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer',
      presetActive === preset
        ? 'bg-primary text-on-primary'
        : 'bg-surface-container-high text-on-surface-variant',
    ].join(' ')

  const desktopPresetBtnClass = (preset: 'today' | 'week' | 'month') =>
    [
      'inline-flex min-h-0 items-center justify-center rounded-lg border px-2.5 py-1.5 text-xs font-bold transition-colors cursor-pointer',
      presetActive === preset
        ? 'bg-primary-fixed/25 text-primary border-primary/35'
        : 'border-outline-variant/50 text-on-surface hover:bg-surface-variant/45 bg-surface-container-lowest',
    ].join(' ')

  const goPrevMonth = () => {
    const { from, to } = shiftMonthBounds(periodFrom, -1)
    pushSearchParams(from, to, { cancelados: includeCancelled, mostrarConcluidos })
  }

  const goNextMonth = () => {
    const { from, to } = shiftMonthBounds(periodFrom, 1)
    pushSearchParams(from, to, { cancelados: includeCancelled, mostrarConcluidos })
  }

  const goToday = () => {
    const { from, to } = todayBounds()
    pushSearchParams(from, to, { cancelados: includeCancelled, mostrarConcluidos })
  }

  const goThisWeek = () => {
    const { from, to } = thisWeekBounds()
    pushSearchParams(from, to, { cancelados: includeCancelled, mostrarConcluidos })
  }

  const goThisMonth = () => {
    const { from, to } = currentMonthBounds()
    pushSearchParams(from, to, { cancelados: includeCancelled, mostrarConcluidos })
  }

  const applyCustomRange = () => {
    if (!localFrom || !localTo) return
    if (localFrom > localTo) return
    pushSearchParams(localFrom, localTo, {
      cancelados: includeCancelled,
      mostrarConcluidos,
    })
    setFiltersExpanded(false)
  }

  const countLabel =
    filteredRequests.length === 1
      ? '1 consulta'
      : `${filteredRequests.length} consultas`

  const filterFlags =
    (mostrarConcluidos ? 1 : 0) + (includeCancelled ? 1 : 0)

  return (
    <div className="flex min-w-0 flex-col gap-3 sm:gap-5">
      <header className="min-w-0">
        <h1 className="text-xl font-extrabold tracking-tight text-on-surface sm:text-2xl md:text-3xl">
          Consultas
        </h1>
        <p className="mt-0.5 text-xs text-on-surface-variant sm:text-sm">
          {periodLabel}
          <span className="mx-1.5 text-outline-variant">·</span>
          {countLabel}
        </p>
      </header>

      {/* Toolbar mobile */}
      <div className="flex min-w-0 flex-col gap-2 sm:hidden">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={goPrevMonth}
            aria-label="Mês anterior"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-outline-variant/40 text-on-surface cursor-pointer hover:bg-surface-variant/40"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <div
            className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            role="group"
            aria-label="Atalhos de período"
          >
            <button type="button" onClick={goToday} className={chipClass('today')}>
              Hoje
            </button>
            <button type="button" onClick={goThisWeek} className={chipClass('week')}>
              Semana
            </button>
            <button type="button" onClick={goThisMonth} className={chipClass('month')}>
              Mês
            </button>
          </div>
          <button
            type="button"
            onClick={goNextMonth}
            aria-label="Próximo mês"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-outline-variant/40 text-on-surface cursor-pointer hover:bg-surface-variant/40"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setFiltersExpanded((v) => !v)}
            aria-expanded={filtersExpanded}
            aria-controls={filtersPanelId}
            aria-label="Filtros"
            className={[
              'relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border cursor-pointer',
              filtersExpanded
                ? 'border-primary/40 bg-primary-fixed/20 text-primary'
                : 'border-outline-variant/40 text-on-surface-variant hover:bg-surface-variant/40',
            ].join(' ')}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            {filterFlags > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-3.5 w-3.5 items-center justify-center rounded-full bg-primary text-[8px] font-bold text-on-primary">
                {filterFlags}
              </span>
            )}
          </button>
        </div>

        <div className="flex items-center justify-between gap-2">
          {mounted && selectedProf ? (
            <p className="min-w-0 truncate text-[11px] font-semibold text-primary">
              <User className="mr-1 inline h-3 w-3" aria-hidden />
              {selectedProf.name}
            </p>
          ) : (
            <span className="text-[11px] text-on-surface-variant">Todos os profissionais</span>
          )}
          {filteredRequests.length > 0 && (
            <ListViewModeToggle
              mode={viewMode}
              onChange={setViewMode}
              hydrated={hydrated}
              className="shrink-0"
            />
          )}
        </div>

        {filtersExpanded && (
          <div
            id={filtersPanelId}
            className="flex flex-col gap-2.5 rounded-xl border border-outline-variant/35 bg-surface-container-low p-3"
          >
            <div className="grid grid-cols-2 gap-2">
              <div className="flex min-w-0 flex-col gap-1">
                <span className="text-[10px] font-semibold uppercase tracking-wide text-on-surface-variant">
                  De
                </span>
                <ClinicalDateField
                  value={localFrom}
                  onChange={setLocalFrom}
                  dialogTitle="Data inicial"
                  yearSpan={10}
                  futureYearSpan={2}
                  disallowFuture={false}
                  placeholder="Início…"
                />
              </div>
              <div className="flex min-w-0 flex-col gap-1">
                <span className="text-[10px] font-semibold uppercase tracking-wide text-on-surface-variant">
                  Até
                </span>
                <ClinicalDateField
                  value={localTo}
                  onChange={setLocalTo}
                  dialogTitle="Data final"
                  yearSpan={10}
                  futureYearSpan={2}
                  disallowFuture={false}
                  placeholder="Fim…"
                />
              </div>
            </div>
            <button
              type="button"
              onClick={applyCustomRange}
              className="h-10 rounded-xl gradient-primary text-sm font-semibold text-on-primary cursor-pointer hover:brightness-110"
            >
              Aplicar
            </button>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <label className="inline-flex cursor-pointer select-none items-center gap-2">
                <input
                  type="checkbox"
                  checked={mostrarConcluidos}
                  onChange={(e) =>
                    pushSearchParams(periodFrom, periodTo, {
                      cancelados: includeCancelled,
                      mostrarConcluidos: e.target.checked,
                    })
                  }
                  className="h-4 w-4 cursor-pointer rounded border-outline-variant"
                />
                <span className="text-xs text-on-surface-variant">Concluídos</span>
              </label>
              <label className="inline-flex cursor-pointer select-none items-center gap-2">
                <input
                  type="checkbox"
                  checked={includeCancelled}
                  onChange={(e) =>
                    pushSearchParams(periodFrom, periodTo, {
                      cancelados: e.target.checked,
                      mostrarConcluidos,
                    })
                  }
                  className="h-4 w-4 cursor-pointer rounded border-outline-variant"
                />
                <span className="text-xs text-on-surface-variant">Cancelados</span>
              </label>
            </div>
          </div>
        )}
      </div>

      {/* Filtros desktop/tablet */}
      <div className="hidden min-w-0 flex-col gap-3 rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-3 shadow-ambient sm:flex touch-manipulation md:p-4">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={goPrevMonth}
              aria-label="Mês anterior"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-outline-variant/50 text-on-surface hover:bg-surface-variant/40 cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={goNextMonth}
              aria-label="Próximo mês"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-outline-variant/50 text-on-surface hover:bg-surface-variant/40 cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button type="button" onClick={goToday} className={desktopPresetBtnClass('today')}>
              Hoje
            </button>
            <button type="button" onClick={goThisWeek} className={desktopPresetBtnClass('week')}>
              Semana
            </button>
            <button type="button" onClick={goThisMonth} className={desktopPresetBtnClass('month')}>
              Mês
            </button>
          </div>

          {mounted && selectedProf && (
            <div className="flex min-w-0 max-w-full items-center gap-1.5 rounded-lg border border-primary/15 bg-primary-fixed/15 px-2.5 py-1.5 sm:max-w-[14rem]">
              <User className="h-3.5 w-3.5 shrink-0 text-primary" />
              <span className="min-w-0 truncate text-xs font-bold text-primary">{selectedProf.name}</span>
            </div>
          )}
        </div>

        <div className="flex min-w-0 flex-col gap-3 lg:flex-row lg:items-end lg:gap-3">
          <div className="grid min-w-0 flex-1 grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-3">
            <div className="flex min-w-0 flex-col gap-1">
              <span className="text-xs font-semibold text-on-surface-variant">De</span>
              <ClinicalDateField
                value={localFrom}
                onChange={setLocalFrom}
                dialogTitle="Data inicial"
                yearSpan={10}
                futureYearSpan={2}
                disallowFuture={false}
                placeholder="Início…"
              />
            </div>
            <div className="flex min-w-0 flex-col gap-1">
              <span className="text-xs font-semibold text-on-surface-variant">Até</span>
              <ClinicalDateField
                value={localTo}
                onChange={setLocalTo}
                dialogTitle="Data final"
                yearSpan={10}
                futureYearSpan={2}
                disallowFuture={false}
                placeholder="Fim…"
              />
            </div>
          </div>
          <button
            type="button"
            onClick={applyCustomRange}
            className="h-10 shrink-0 rounded-xl gradient-primary px-4 text-xs font-semibold text-on-primary cursor-pointer hover:brightness-110"
          >
            Aplicar
          </button>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 lg:pb-2">
            <label className="inline-flex cursor-pointer select-none items-center gap-2">
              <input
                type="checkbox"
                checked={mostrarConcluidos}
                onChange={(e) =>
                  pushSearchParams(periodFrom, periodTo, {
                    cancelados: includeCancelled,
                    mostrarConcluidos: e.target.checked,
                  })
                }
                className="h-4 w-4 shrink-0 cursor-pointer rounded border-outline-variant"
              />
              <span className="text-xs text-on-surface-variant">Concluídos</span>
            </label>
            <label className="inline-flex cursor-pointer select-none items-center gap-2">
              <input
                type="checkbox"
                checked={includeCancelled}
                onChange={(e) =>
                  pushSearchParams(periodFrom, periodTo, {
                    cancelados: e.target.checked,
                    mostrarConcluidos,
                  })
                }
                className="h-4 w-4 shrink-0 cursor-pointer rounded border-outline-variant"
              />
              <span className="text-xs text-on-surface-variant">Cancelados</span>
            </label>
          </div>
        </div>
      </div>

      <div className="relative min-w-0 sm:min-h-[320px]">
        {filteredRequests.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-outline-variant/30 bg-surface-container-lowest py-10 sm:rounded-3xl sm:py-16 sm:shadow-ambient">
            <AlertCircle className="h-6 w-6 text-primary sm:h-7 sm:w-7" />
            <p className="text-sm font-bold text-on-surface sm:text-base">Nenhuma consulta neste período</p>
            <p className="max-w-xs px-4 text-center text-xs text-on-surface-variant sm:text-sm">
              {mounted && selectedProf
                ? `Ajuste filtros ou profissional · ${selectedProf.name}`
                : !mostrarConcluidos
                  ? 'Amplie o período ou inclua concluídos.'
                  : 'Ajuste as datas ou inclua cancelados.'}
            </p>
          </div>
        ) : (
          <>
            <div className="mb-2 hidden items-center justify-between gap-3 sm:mb-3 sm:flex">
              <p className="text-sm font-semibold text-on-surface">{countLabel}</p>
              <ListViewModeToggle
                mode={viewMode}
                onChange={setViewMode}
                hydrated={hydrated}
              />
            </div>

            {viewMode === 'list' ? (
              <ul
                className="overflow-hidden rounded-lg border border-outline-variant/30 sm:hidden"
                aria-label="Consultas em lista"
              >
                {filteredRequests.map((r) => (
                  <PeriodBookingDenseRow key={r.id} request={r} />
                ))}
              </ul>
            ) : (
              <div className="flex flex-col gap-2 sm:hidden" aria-label="Consultas em cards">
                {filteredRequests.map((r) => (
                  <PeriodBookingCard key={r.id} request={r} />
                ))}
              </div>
            )}

            {viewMode === 'list' ? (
              <ul className="hidden min-w-0 flex-col gap-2 sm:flex" aria-label="Consultas em lista">
                {filteredRequests.map((r) => (
                  <PeriodBookingListRow key={r.id} request={r} />
                ))}
              </ul>
            ) : (
              <div className="hidden min-w-0 grid-cols-1 gap-4 sm:grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {filteredRequests.map((r) => (
                  <PeriodBookingCard key={r.id} request={r} />
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  )
}
