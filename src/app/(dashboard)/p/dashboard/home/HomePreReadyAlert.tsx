'use client'

import Link from 'next/link'
import { ClipboardCheck } from 'lucide-react'
import type { TodayBooking } from '@/lib/actions/booking-request'
import {
  BOOKING_PRE_READY_LABEL,
  isBookingPreAttendanceReady,
} from '@/lib/booking/booking-waiting-state'
import { patientWorkspaceUrl, clientKeyFromBooking } from '@/lib/patients/patient-workspace-url'

export function HomePreReadyAlert({ bookings }: { bookings: TodayBooking[] }) {
  const ready = bookings.filter(isBookingPreAttendanceReady)
  if (ready.length === 0) return null

  const first = ready[0]
  const href = patientWorkspaceUrl({
    clientKey: clientKeyFromBooking(first),
    bookingId: first.id,
  })

  return (
    <div
      role="status"
      aria-live="polite"
      className="rounded-2xl border-2 border-primary/45 bg-gradient-to-r from-primary/10 via-primary/5 to-secondary/5 px-4 py-4 sm:px-5"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-start gap-3">
          <span className="relative mt-0.5 flex h-3 w-3 shrink-0">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-50" />
            <span className="relative inline-flex h-full w-full rounded-full bg-primary" />
          </span>
          <div className="min-w-0">
            <p className="flex items-center gap-2 text-sm font-bold text-on-surface">
              <ClipboardCheck className="h-4 w-4 shrink-0 text-primary" aria-hidden />
              {ready.length === 1
                ? `1 paciente ${BOOKING_PRE_READY_LABEL.toLowerCase()}`
                : `${ready.length} pacientes ${BOOKING_PRE_READY_LABEL.toLowerCase()}`}
            </p>
            <p className="mt-0.5 truncate text-xs text-on-surface-variant">
              {first.patient_name}
              {ready.length > 1 ? ` e mais ${ready.length - 1}` : ''}
              {first.service_name ? ` · ${first.service_name}` : ''}
              {' · Assumir no consultório'}
            </p>
          </div>
        </div>
        <Link
          href={href}
          className="inline-flex shrink-0 cursor-pointer items-center justify-center rounded-xl bg-primary px-4 py-2.5 text-sm font-bold text-on-primary transition-opacity hover:opacity-90"
        >
          Assumir
        </Link>
      </div>
    </div>
  )
}
