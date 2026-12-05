import { CalendarDays, Compass } from 'lucide-react'
import { getPatientBookingsPartitioned } from '@/lib/patient-bookings'
import { PatientBookingCard } from '../_components/PatientBookingUi'

export default async function ClientAppointmentsPage() {
  const { active } = await getPatientBookingsPartitioned()

  return (
    <div className="space-y-6 pb-8">
      <div>
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-on-surface-variant">Consultas</p>
        <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-on-surface md:text-3xl">
          Minhas consultas agendadas
        </h1>
        <p className="mt-2 max-w-xl text-sm text-on-surface-variant md:text-[15px]">
          Solicitações e horários confirmados vinculados à sua conta.
        </p>
      </div>

      {active.length === 0 ? (
        <div className="rounded-3xl border border-outline-variant/40 bg-surface-container-lowest p-8 shadow-ambient">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10">
            <CalendarDays className="h-6 w-6 text-primary" />
          </div>
          <p className="text-base font-bold text-on-surface">Nenhuma consulta agendada</p>
          <p className="mt-1 max-w-md text-sm text-on-surface-variant">
            Quando você agendar pelo link de uma clínica estando logado, seus horários aparecerão aqui.
          </p>
          <button
            type="button"
            disabled
            aria-disabled="true"
            className="mt-5 inline-flex cursor-not-allowed items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-on-primary opacity-60"
          >
            <Compass className="h-4 w-4" />
            Explorar clínicas
          </button>
        </div>
      ) : (
        <ul className="space-y-3">
          {active.map((row) => (
            <li key={row.id}>
              <PatientBookingCard row={row} showStatus />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
