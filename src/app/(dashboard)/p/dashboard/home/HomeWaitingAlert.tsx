'use client'

import Link from 'next/link'
import { UserCheck } from 'lucide-react'
import type { TodayBooking } from '@/lib/actions/booking-request'
import { isBookingWaiting } from '@/lib/booking/booking-waiting-state'

export function HomeWaitingAlert({ bookings }: { bookings: TodayBooking[] }) {
  const waiting = bookings.filter(isBookingWaiting)
  if (waiting.length === 0) return null

  const first = waiting[0]

  return (
    <div
      role="status"
      aria-live="polite"
      className="rounded-2xl border-2 border-amber-400/60 bg-gradient-to-r from-amber-50 via-amber-50/95 to-orange-50/70 px-4 py-4 dark:border-amber-500/45 dark:from-amber-950/50 dark:via-amber-950/35 dark:to-orange-950/25 sm:px-5"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span className="relative mt-0.5 flex h-3 w-3 shrink-0">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-500 opacity-60" />
            <span className="relative inline-flex h-full w-full rounded-full bg-amber-500" />
          </span>
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-sm font-bold text-amber-950 dark:text-amber-50">
              <UserCheck className="h-4 w-4 shrink-0 text-amber-700 dark:text-amber-400" aria-hidden />
              {waiting.length === 1
                ? '1 paciente aguardando atendimento'
                : `${waiting.length} pacientes aguardando atendimento`}
            </p>
            <p className="mt-0.5 truncate text-xs text-amber-900/85 dark:text-amber-100/85">
              {first.patient_name}
              {waiting.length > 1 ? ` e mais ${waiting.length - 1}` : ''}
              {first.preferred_time ? ` · ${first.preferred_time.slice(0, 5)}` : ''}
            </p>
          </div>
        </div>
        <Link
          href="/p/dashboard/check-in"
          className="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-xl bg-amber-600 px-4 py-2.5 text-sm font-bold text-white transition-opacity hover:opacity-90 dark:bg-amber-500 dark:text-amber-950"
        >
          Ver check-in
        </Link>
      </div>
    </div>
  )
}
