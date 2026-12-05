import Link from 'next/link'
import { Bell, CalendarDays, ChevronRight } from 'lucide-react'
import type { PatientBookingRow } from '@/lib/patient-bookings'
import {
  formatPatientBookingSchedule,
  PatientBookingWhereLine,
  PatientStatusBadge,
} from './PatientBookingUi'
import { clientCard, clientIconTile, clientInsetPanel } from './client-home-styles'

type Props = {
  nextBooking: PatientBookingRow | null
  otherUpcoming: PatientBookingRow[]
}

export function ClientHomeAside({ nextBooking, otherUpcoming }: Props) {
  return (
    <aside className="flex flex-col gap-4">
      <section className={`${clientCard} p-4 sm:p-5`}>
        <header className="mb-2 flex items-center gap-2">
          <span className={clientIconTile}>
            <Bell className="h-4 w-4" />
          </span>
          <h3 className="text-sm font-bold text-on-surface">Avisos</h3>
        </header>
        <p className="text-sm leading-relaxed text-on-surface-variant">Nenhum aviso no momento.</p>
      </section>

      <section className={`${clientCard} p-4 sm:p-5`}>
        <header className="mb-3 flex items-center gap-2">
          <span className={clientIconTile}>
            <CalendarDays className="h-4 w-4" />
          </span>
          <h3 className="text-sm font-bold text-on-surface">Próxima consulta</h3>
        </header>

        {nextBooking ? (
          <div className="space-y-3">
            <div className={`${clientInsetPanel} p-3.5`}>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-on-surface">
                    {nextBooking.service_name ?? 'Consulta'}
                  </p>
                  <p className="mt-0.5 text-xs text-on-surface-variant">
                    {formatPatientBookingSchedule(nextBooking)}
                  </p>
                </div>
                <PatientStatusBadge status={nextBooking.status} />
              </div>
              <div className="mt-2.5 text-xs">
                <PatientBookingWhereLine row={nextBooking} />
              </div>
            </div>

            {otherUpcoming.length > 0 ? (
              <ul className="space-y-2 border-t border-outline-variant/40 pt-3">
                {otherUpcoming.map((row) => (
                  <li key={row.id} className="text-xs leading-relaxed text-on-surface-variant">
                    <span className="font-medium text-on-surface">{row.service_name ?? 'Consulta'}</span>
                    <span className="mx-1.5 text-outline">·</span>
                    {formatPatientBookingSchedule(row)}
                  </li>
                ))}
              </ul>
            ) : null}

            <Link
              href="/home/appointments"
              className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
            >
              Ver todas as consultas
              <ChevronRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        ) : (
          <p className="text-sm leading-relaxed text-on-surface-variant">
            Você ainda não tem consulta agendada na sua conta.
          </p>
        )}
      </section>
    </aside>
  )
}
