'use client'

import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { Printer, X } from 'lucide-react'
import type { BookingRequest } from '@/lib/actions/booking-request'
import { getDaySheetPatientCities } from '@/lib/actions/day-sheet-cities'
import { buildDaySheetPages, formatDaySheetHeading, type DaySheetPage } from '@/lib/agenda/day-sheet-model'

type LocationCity = { name: string; city?: string | null }

const PRINT_CSS = `
@page { size: A4 portrait; margin: 7mm 8mm; }
@media print {
  html, body { background: #fff !important; height: auto !important; overflow: visible !important; }
  body > *:not(#klieen-day-sheet-print) { display: none !important; }
  #klieen-day-sheet-print {
    display: block !important;
    position: static !important;
    inset: auto !important;
    width: auto !important;
    height: auto !important;
    overflow: visible !important;
    background: #fff !important;
  }
  #klieen-day-sheet-print .day-sheet-screen-only { display: none !important; }
  #klieen-day-sheet-print .day-sheet-scroll {
    display: block !important;
    overflow: visible !important;
    padding: 0 !important;
    background: #fff !important;
  }
  #klieen-day-sheet-print .day-sheet-page {
    width: auto !important;
    min-height: 0 !important;
    margin: 0 !important;
    padding: 0 !important;
    box-shadow: none !important;
    break-after: page;
    page-break-after: always;
  }
  #klieen-day-sheet-print .day-sheet-page:last-child {
    break-after: auto;
    page-break-after: auto;
  }
}
.day-sheet-page { color: #111; background: #fff; }
.day-sheet-head {
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: 10px;
  padding-bottom: 3px;
  border-bottom: 2px solid #111;
}
.day-sheet-weekday {
  margin: 0;
  font-size: 20px;
  font-weight: 800;
  letter-spacing: -0.03em;
  line-height: 1;
  text-transform: uppercase;
}
.day-sheet-date { margin: 1px 0 0; font-size: 12px; font-weight: 700; line-height: 1.15; }
.day-sheet-meta {
  display: flex;
  gap: 14px;
  margin: 0;
  text-align: right;
}
.day-sheet-meta span {
  display: block;
  font-size: 8px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: #444;
  line-height: 1.1;
}
.day-sheet-meta strong {
  display: block;
  margin-top: 1px;
  max-width: 62mm;
  font-size: 12px;
  font-weight: 800;
  line-height: 1.15;
}
.day-sheet-count { margin: 1px 0 0; font-size: 9px; font-weight: 700; color: #333; }
.day-sheet-table { width: 100%; border-collapse: collapse; margin-top: 3px; table-layout: fixed; }
.day-sheet-table thead { display: table-header-group; }
.day-sheet-table th {
  padding: 2px 3px 3px;
  border-bottom: 1.5px solid #111;
  font-size: 8px;
  font-weight: 800;
  letter-spacing: 0.04em;
  text-align: left;
  text-transform: uppercase;
}
.day-sheet-table td {
  padding: 2px 3px;
  border-bottom: 1px solid #d0d0d0;
  vertical-align: middle;
  overflow: hidden;
}
.day-sheet-table tr { break-inside: avoid; page-break-inside: avoid; }
.day-sheet-time {
  width: 14mm;
  font-size: 11px;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.day-sheet-name {
  width: 46mm;
  font-size: 11px;
  font-weight: 800;
  line-height: 1.15;
}
.day-sheet-check { width: 10mm; text-align: center; }
.day-sheet-box {
  display: inline-block;
  width: 3.6mm;
  height: 3.6mm;
  border: 1.25px solid #111;
  vertical-align: middle;
}
.day-sheet-city { width: 28mm; font-size: 9px; font-weight: 600; line-height: 1.15; }
.day-sheet-convenio { width: 32mm; font-size: 9px; font-weight: 700; line-height: 1.15; }
.day-sheet-notes { font-size: 9px; font-weight: 600; line-height: 1.15; }
.day-sheet-clamp {
  display: -webkit-box;
  overflow: hidden;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
}
.day-sheet-empty { padding: 10px 4px; font-size: 11px; color: #444; }
`

export function DaySheetPrint({
  dateIso,
  requests,
  professionalName,
  locationsById,
  onClose,
}: {
  dateIso: string
  requests: BookingRequest[]
  professionalName: string | null
  locationsById: Record<string, LocationCity>
  onClose: () => void
}) {
  const [cities, setCities] = useState<Record<string, string>>({})
  const [loadingCities, setLoadingCities] = useState(true)
  const heading = formatDaySheetHeading(dateIso)
  const patientKey = useMemo(
    () =>
      requests
        .map((request) => request.business_patient_id)
        .filter((id): id is string => Boolean(id))
        .sort()
        .join(','),
    [requests],
  )

  useEffect(() => {
    let cancelled = false
    const ids = patientKey ? patientKey.split(',') : []
    if (ids.length === 0) {
      setCities({})
      setLoadingCities(false)
      return
    }
    setLoadingCities(true)
    void getDaySheetPatientCities(ids)
      .then((next) => {
        if (cancelled) return
        setCities(next)
        setLoadingCities(false)
      })
      .catch(() => {
        if (cancelled) return
        setCities({})
        setLoadingCities(false)
      })
    return () => {
      cancelled = true
    }
  }, [patientKey])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const locationCityById = useMemo(() => {
    const map: Record<string, string | null> = {}
    for (const [id, location] of Object.entries(locationsById)) map[id] = location.city ?? null
    return map
  }, [locationsById])

  const pages = useMemo(
    () =>
      buildDaySheetPages({
        requests,
        citiesByPatientId: cities,
        locationCityById,
        fallbackProfessionalName: professionalName,
      }),
    [requests, cities, locationCityById, professionalName],
  )

  if (typeof document === 'undefined') return null

  return createPortal(
    <div id="klieen-day-sheet-print" className="fixed inset-0 z-[200] flex flex-col bg-slate-900/55" role="dialog" aria-modal="true" aria-label="Folha do dia">
      <style>{PRINT_CSS}</style>
      <div className="day-sheet-screen-only flex shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-slate-950 px-4 py-3 text-white">
        <div className="min-w-0">
          <p className="text-sm font-bold">Folha do dia · A4</p>
          <p className="truncate text-xs text-white/70">
            {heading.weekday}, {heading.dateLabel}
            {loadingCities ? ' · buscando cidades…' : ''}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-white px-3 text-sm font-bold text-slate-950"
          >
            <Printer className="h-4 w-4" />
            Imprimir
          </button>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-white hover:bg-white/10"
          >
            <X className="h-4 w-4" />
            Fechar
          </button>
        </div>
      </div>
      <div className="day-sheet-scroll flex flex-1 flex-col items-center gap-4 overflow-auto bg-slate-200 px-3 py-4">
        {pages.map((page, index) => (
          <DaySheetPageView
            key={page.key}
            page={page}
            heading={heading}
            pageIndex={index}
            pageCount={pages.length}
          />
        ))}
      </div>
    </div>,
    document.body,
  )
}

function DaySheetPageView({
  page,
  heading,
  pageIndex,
  pageCount,
}: {
  page: DaySheetPage
  heading: { weekday: string; dateLabel: string }
  pageIndex: number
  pageCount: number
}) {
  const countLabel =
    page.rows.length === 1 ? '1 horário' : `${page.rows.length} horários`

  const place = locationHeading(page.locationName, page.locationCity)

  return (
    <article className="day-sheet-page w-[min(210mm,100%)] min-h-[297mm] bg-white px-[8mm] py-[7mm] shadow-xl">
      <header className="day-sheet-head">
        <div>
          <h1 className="day-sheet-weekday">{heading.weekday}</h1>
          <p className="day-sheet-date">{heading.dateLabel}</p>
          <p className="day-sheet-count">
            {countLabel}
            {pageCount > 1 ? ` · folha ${pageIndex + 1} de ${pageCount}` : ''}
          </p>
        </div>
        <div className="day-sheet-meta">
          <div>
            <span>Local de atendimento</span>
            <strong>{place}</strong>
          </div>
          <div>
            <span>Profissional</span>
            <strong>{page.professionalName}</strong>
          </div>
        </div>
      </header>
      <table className="day-sheet-table">
        <thead>
          <tr>
            <th>Horário</th>
            <th>Nome</th>
            <th className="day-sheet-check">Conf.</th>
            <th>Cidade</th>
            <th>Convênio</th>
            <th>Observação</th>
          </tr>
        </thead>
        <tbody>
          {page.rows.length === 0 ? (
            <tr>
              <td className="day-sheet-empty" colSpan={6}>
                Nenhum horário neste dia.
              </td>
            </tr>
          ) : (
            page.rows.map((row) => (
              <tr key={row.id}>
                <td className="day-sheet-time">{row.timeLabel}</td>
                <td className="day-sheet-name">
                  <span className="day-sheet-clamp">{row.patientName}</span>
                </td>
                <td className="day-sheet-check">
                  <span className="day-sheet-box" aria-label="Confirmação em branco" />
                </td>
                <td className="day-sheet-city">
                  <span className="day-sheet-clamp">{row.city}</span>
                </td>
                <td className="day-sheet-convenio">
                  <span className="day-sheet-clamp">{row.convenio}</span>
                </td>
                <td className="day-sheet-notes">
                  <span className="day-sheet-clamp">{row.notes}</span>
                </td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </article>
  )
}

function locationHeading(name: string, city: string | null): string {
  if (!city) return name
  if (name.toLocaleLowerCase('pt-BR').includes(city.toLocaleLowerCase('pt-BR'))) return name
  return `${name} · ${city}`
}
