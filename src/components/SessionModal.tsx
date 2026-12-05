'use client'

import { useState, useEffect, useTransition } from 'react'
import {
  X, Play, Square, CheckCircle2, CalendarPlus,
  Loader2, Clock, UserCircle2, CalendarDays, Phone,
} from 'lucide-react'
import { useRouter } from 'next/navigation'
import type { BookingRequest } from '@/lib/actions/booking-request'
import { markBookingDoneWithBilling, scheduleNextSession } from '@/lib/actions/booking-request'
import { FinalizeConsultationBillingModal } from '@/components/FinalizeConsultationBillingModal'

type Phase = 'idle' | 'in_session' | 'completed'

interface Props {
  request: BookingRequest
  onClose: () => void
  onDone?: (id: string) => void
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function p2(n: number) { return String(n).padStart(2, '0') }

function formatPhone(p: string) {
  let d = p.replace(/\D/g, '')
  if (d.startsWith('55') && (d.length === 12 || d.length === 13)) d = d.slice(2)
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return p
}

function formatDate(iso: string) {
  const [y, m, d] = iso.split('-')
  return `${d}/${m}/${y}`
}

function formatTime(date: Date) {
  return `${p2(date.getHours())}:${p2(date.getMinutes())}`
}

function formatElapsed(sec: number) {
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  return h > 0 ? `${p2(h)}:${p2(m)}:${p2(s)}` : `${p2(m)}:${p2(s)}`
}

function formatDuration(sec: number) {
  const h = Math.floor(sec / 3600)
  const m = Math.floor((sec % 3600) / 60)
  const s = sec % 60
  if (h > 0) return `${h}h ${m}min`
  if (m > 0) return s > 0 ? `${m}min ${s}s` : `${m} minutos`
  return `${s} segundos`
}

function nextWeekDate(iso: string | null): string {
  const d = iso ? new Date(iso + 'T00:00:00') : new Date()
  d.setDate(d.getDate() + 7)
  return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`
}

// ── Component ────────────────────────────────────────────────────────────────

export function SessionModal({ request, onClose, onDone }: Props) {
  const router = useRouter()

  const [phase, setPhase] = useState<Phase>('idle')
  const [checkInTime, setCheckInTime] = useState<Date | null>(null)
  const [checkOutTime, setCheckOutTime] = useState<Date | null>(null)
  const [elapsed, setElapsed] = useState(0)
  const [finalSec, setFinalSec] = useState(0)
  const [obs, setObs] = useState('')

  // Next session
  const [nextDate, setNextDate] = useState(nextWeekDate(request.preferred_date))
  const [nextTime, setNextTime] = useState(request.preferred_time?.slice(0, 5) ?? '')
  const [isPending, startTransition] = useTransition()
  const [nextScheduled, setNextScheduled] = useState(false)
  const [nextError, setNextError] = useState<string | null>(null)
  const [billingCheckoutOpen, setBillingCheckoutOpen] = useState(false)

  // Live timer
  useEffect(() => {
    if (phase !== 'in_session') return
    const id = window.setInterval(() => setElapsed(e => e + 1), 1000)
    return () => window.clearInterval(id)
  }, [phase])

  // ESC to close
  useEffect(() => {
    const fn = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', fn)
    return () => window.removeEventListener('keydown', fn)
  }, [onClose])

  function handleCheckIn() {
    setCheckInTime(new Date())
    setElapsed(0)
    setPhase('in_session')
  }

  function handleCheckOut() {
    setCheckOutTime(new Date())
    setFinalSec(elapsed)
    setPhase('completed')
  }

  function handleScheduleNext() {
    if (!nextDate || !nextTime) return
    setNextError(null)
    startTransition(async () => {
      const res = await scheduleNextSession({
        patientName:      request.patient_name,
        patientPhone:     request.patient_phone,
        date:             nextDate,
        time:             nextTime,
        serviceName:      request.service_name,
        professionalName: request.professional_name,
        serviceId:        request.service_id,
        serviceDurationMin: request.service_duration_min,
        professionalId:   request.professional_id,
        locationId:       request.location_id,
        locationName:     request.location_name,
        patientConvenio:  request.patient_convenio,
      })
      if (res.error) {
        setNextError(res.error)
      } else {
        setNextScheduled(true)
        router.refresh()
      }
    })
  }

  const initials = request.patient_name
    .split(' ').filter(Boolean).slice(0, 2).map(n => n[0]).join('').toUpperCase()

  return (
    <>
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm"
      onClick={e => { if (e.target === e.currentTarget) onClose() }}
    >
      <div className="relative bg-white dark:bg-slate-900 rounded-3xl shadow-2xl w-full max-w-md flex flex-col max-h-[92vh] overflow-hidden">

        {/* ══════════════════════════════════════════════
            PHASE 1 — IDLE: appointment details + check-in
            ══════════════════════════════════════════════ */}
        {phase === 'idle' && (
          <>
            {/* Header */}
            <div className="flex items-center justify-between px-6 pt-5 pb-3 shrink-0">
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-blue-500" />
                <span className="text-xs font-bold uppercase tracking-wider text-blue-600">Agendado</span>
                {request.preferred_time && (
                  <>
                    <span className="text-slate-300">·</span>
                    <span className="text-xs font-semibold text-slate-500">
                      {request.preferred_time.slice(0, 5)}
                    </span>
                  </>
                )}
              </div>
              <button
                onClick={onClose}
                className="w-8 h-8 flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-600 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Patient hero */}
            <div className="flex items-center gap-4 px-6 pb-4 shrink-0">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-blue-500 to-blue-700 text-white text-xl font-bold flex items-center justify-center shadow-lg shadow-blue-200 shrink-0">
                {initials}
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-50 leading-tight">{request.patient_name}</h2>
                <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-1.5">
                  <Phone className="w-3 h-3" />
                  {formatPhone(request.patient_phone)}
                </p>
              </div>
            </div>

            {/* Info rows */}
            <div className="mx-6 mb-5 rounded-2xl border border-slate-100 dark:border-slate-800 overflow-hidden divide-y divide-slate-50 dark:divide-slate-800 bg-slate-50/60 dark:bg-slate-800/40 shrink-0">
              {request.preferred_date && (
                <div className="flex items-center gap-3 px-4 py-3">
                  <span className="w-7 h-7 rounded-lg bg-white dark:bg-slate-700 border border-slate-100 dark:border-slate-600 flex items-center justify-center shrink-0">
                    <CalendarDays className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                  </span>
                  <span className="text-sm text-slate-700 dark:text-slate-300">
                    {formatDate(request.preferred_date)}
                    {request.preferred_time && (
                      <span className="font-semibold"> às {request.preferred_time.slice(0, 5)}</span>
                    )}
                  </span>
                </div>
              )}
              {request.service_name && (
                <div className="flex items-center gap-3 px-4 py-3">
                  <span className="w-7 h-7 rounded-lg bg-white dark:bg-slate-700 border border-slate-100 dark:border-slate-600 flex items-center justify-center shrink-0">
                    
                  </span>
                  <span className="text-sm text-slate-700 dark:text-slate-300">{request.service_name}</span>
                </div>
              )}
              {request.professional_name && (
                <div className="flex items-center gap-3 px-4 py-3">
                  <span className="w-7 h-7 rounded-lg bg-white dark:bg-slate-700 border border-slate-100 dark:border-slate-600 flex items-center justify-center shrink-0">
                    <UserCircle2 className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
                  </span>
                  <span className="text-sm text-slate-700 dark:text-slate-300">{request.professional_name}</span>
                </div>
              )}

              {request.notes && (
                <div className="flex items-start gap-3 px-4 py-3">
                  <span className="w-7 h-7 rounded-lg bg-white dark:bg-slate-700 border border-slate-100 dark:border-slate-600 flex items-center justify-center shrink-0 mt-0.5">
                    <svg className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <path d="M9 12h6M9 16h6M9 8h6M5 3h14a2 2 0 012 2v16a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2z" />
                    </svg>
                  </span>
                  <span className="text-sm text-slate-600 dark:text-slate-300 italic leading-relaxed">{request.notes}</span>
                </div>
              )}
            </div>

            {/* Check-in CTA */}
            <div className="px-6 pb-6 shrink-0">
              <button
                onClick={handleCheckIn}
                className="w-full flex items-center justify-center gap-2.5 bg-blue-600 hover:bg-blue-700 text-white font-bold py-4 rounded-2xl transition-colors cursor-pointer shadow-lg shadow-blue-200 text-base"
              >
                <Play className="w-5 h-5 fill-white" />
                Iniciar atendimento
              </button>
            </div>
          </>
        )}

        {/* ══════════════════════════════════════════════
            PHASE 2 — IN SESSION: timer + obs + check-out
            ══════════════════════════════════════════════ */}
        {phase === 'in_session' && (
          <>
            {/* Live header */}
            <div className="bg-gradient-to-br from-blue-600 to-blue-700 px-6 pt-5 pb-6 shrink-0">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2.5">
                  <span className="relative flex">
                    <span className="absolute inline-flex h-full w-full rounded-full bg-white/40 animate-ping" />
                    <span className="relative w-2.5 h-2.5 rounded-full bg-white" />
                  </span>
                  <span className="text-sm font-bold uppercase tracking-wider text-white">Em atendimento</span>
                </div>
                <button
                  onClick={onClose}
                  className="w-8 h-8 flex items-center justify-center rounded-xl bg-white/20 hover:bg-white/30 text-white transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="text-5xl font-bold tabular-nums tracking-tight text-white">
                {formatElapsed(elapsed)}
              </div>
              <p className="text-sm text-blue-200 mt-1.5">
                Iniciado às {checkInTime ? formatTime(checkInTime) : '--:--'}
              </p>
            </div>

            {/* Patient compact row */}
            <div className="flex items-center gap-3 px-6 py-4 border-b border-slate-100 dark:border-slate-800 shrink-0">
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-blue-700 text-white text-sm font-bold flex items-center justify-center shrink-0">
                {initials}
              </div>
              <div>
                <p className="text-sm font-bold text-slate-800 dark:text-slate-100">{request.patient_name}</p>
                {request.service_name && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">{request.service_name}</p>
                )}
              </div>
            </div>

            {/* Observations */}
            <div className="flex-1 overflow-y-auto px-6 py-4">
              <label className="block text-xs font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-2">
                Observações desta sessão
              </label>
              <textarea
                value={obs}
                onChange={e => setObs(e.target.value)}
                placeholder="Evolução, procedimentos realizados, intercorrências…"
                rows={5}
                className="w-full resize-none rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-4 py-3 text-sm text-slate-800 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-400 focus:bg-white dark:focus:bg-slate-800 transition-colors"
              />
            </div>

            {/* Check-out CTA */}
            <div className="px-6 py-5 border-t border-slate-100 dark:border-slate-800 shrink-0">
              <button
                onClick={handleCheckOut}
                className="w-full flex items-center justify-center gap-2.5 bg-slate-800 hover:bg-slate-900 text-white font-bold py-4 rounded-2xl transition-colors cursor-pointer text-base"
              >
                <Square className="w-4 h-4 fill-white" />
                Encerrar atendimento
              </button>
            </div>
          </>
        )}

        {/* ══════════════════════════════════════════════
            PHASE 3 — COMPLETED: summary + next session
            ══════════════════════════════════════════════ */}
        {phase === 'completed' && (
          <>
            {/* Header */}
            <div className="flex items-center justify-between px-6 pt-5 pb-3 shrink-0">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-5 h-5 text-green-500" />
                <span className="text-base font-bold text-slate-800 dark:text-slate-100">Atendimento concluído</span>
              </div>
              <button
                onClick={onClose}
                className="w-8 h-8 flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-6 pb-4 space-y-4">
              {/* Duration card */}
              <div className="flex items-center gap-4 bg-green-50 border border-green-100 rounded-2xl px-4 py-4">
                <div className="w-11 h-11 rounded-2xl bg-green-100 text-green-600 flex items-center justify-center shrink-0">
                  <Clock className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-green-800">Duração da sessão</p>
                  <p className="text-xl font-bold text-green-700">{formatDuration(finalSec)}</p>
                  {checkInTime && checkOutTime && (
                    <p className="text-xs text-green-600 mt-0.5">
                      {formatTime(checkInTime)} → {formatTime(checkOutTime)}
                    </p>
                  )}
                </div>
              </div>

              {/* Patient compact */}
              <div className="flex items-center gap-3 bg-slate-50 dark:bg-slate-800 border border-slate-100 dark:border-slate-700 rounded-2xl px-4 py-3">
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-500 to-blue-700 text-white text-sm font-bold flex items-center justify-center shrink-0">
                  {initials}
                </div>
                <div>
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-100">{request.patient_name}</p>
                  {request.service_name && <p className="text-xs text-slate-500 dark:text-slate-400">{request.service_name}</p>}
                </div>
              </div>

              {/* Next session */}
              {!nextScheduled ? (
                <div className="border border-slate-200 dark:border-slate-700 rounded-2xl overflow-hidden">
                  <div className="flex items-center gap-2 px-4 py-3 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700">
                    <CalendarPlus className="w-4 h-4 text-blue-600" />
                    <span className="text-sm font-bold text-slate-800 dark:text-slate-100">Agendar próxima sessão</span>
                  </div>
                  <div className="px-4 py-4 space-y-3">
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">Data</label>
                        <input
                          type="date"
                          value={nextDate}
                          min={new Date().toISOString().slice(0, 10)}
                          onChange={e => setNextDate(e.target.value)}
                          className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-500 dark:text-slate-400 mb-1.5">Horário</label>
                        <input
                          type="time"
                          value={nextTime}
                          onChange={e => setNextTime(e.target.value)}
                          className="w-full px-3 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-sm focus:outline-none focus:ring-2 focus:ring-blue-400"
                        />
                      </div>
                    </div>
                    {nextError && (
                      <p className="text-xs text-red-600 font-medium">{nextError}</p>
                    )}
                    <button
                      onClick={handleScheduleNext}
                      disabled={isPending || !nextDate || !nextTime}
                      className="w-full flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-semibold py-3 rounded-xl transition-colors cursor-pointer text-sm"
                    >
                      {isPending
                        ? <><Loader2 className="w-4 h-4 animate-spin" /> Agendando…</>
                        : <><CalendarPlus className="w-4 h-4" /> Confirmar agendamento</>
                      }
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-3 bg-blue-50 border border-blue-100 rounded-2xl px-4 py-4">
                  <CheckCircle2 className="w-5 h-5 text-blue-500 shrink-0" />
                  <div>
                    <p className="text-sm font-bold text-blue-800">Próxima sessão agendada!</p>
                    <p className="text-xs text-blue-600 mt-0.5">
                      {formatDate(nextDate)} às {nextTime}
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Check-out */}
            <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800 shrink-0">
              <button
                onClick={() => setBillingCheckoutOpen(true)}
                className="w-full flex items-center justify-center gap-2 bg-slate-800 hover:bg-slate-900 text-white font-bold py-3 rounded-xl transition-colors cursor-pointer text-sm"
              >
                <Square className="w-4 h-4 fill-white" />
                Check-out
              </button>
            </div>
          </>
        )}
      </div>
    </div>

    {billingCheckoutOpen ? (
      <FinalizeConsultationBillingModal
        request={request}
        heading="Check-out da consulta"
        submitLabel="Confirmar check-out"
        submitBilling={(payload) =>
          markBookingDoneWithBilling(
            request.id,
            payload.billing,
            payload.returnIntervalMonths !== undefined
              ? { intervalMonths: payload.returnIntervalMonths }
              : undefined,
          )
        }
        onClose={() => setBillingCheckoutOpen(false)}
        onSuccess={() => {
          onDone?.(request.id)
          router.refresh()
          setBillingCheckoutOpen(false)
          onClose()
        }}
      />
    ) : null}
    </>
  )
}
